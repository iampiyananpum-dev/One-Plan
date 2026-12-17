import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, Edit3, ExternalLink, FileText, Printer, Search } from 'lucide-react';
import {
  ONE_PLAN_ASPECT_META,
  OPERATIONAL_UNITS,
  OperationalUnit,
  READINESS_LEVELS,
  SurveyRecord,
} from '../types/survey';
import { exportOnePlanToWord } from '../utils/wordExport';
import { FormSectionTabId } from './SurveyForm';
import { PersonSectionSwitcher } from './PersonSectionSwitcher';

interface OnePlanReportViewProps {
  records: SurveyRecord[];
  initialSelectedRecordId?: string;
  onEditRecord: (record: SurveyRecord, initialTab?: FormSectionTabId) => void;
  onOpenCareerPlan?: (record: SurveyRecord) => void;
  onOpenHousehold?: (record: SurveyRecord) => void;
  onExportExcel: (filteredRecords: SurveyRecord[]) => void;
}

export const OnePlanReportView: React.FC<OnePlanReportViewProps> = ({
  records,
  initialSelectedRecordId = 'ALL',
  onEditRecord,
  onOpenCareerPlan,
  onOpenHousehold,
  onExportExcel,
}) => {
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>('ทั้งหมด');
  const [searchText, setSearchText] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(initialSelectedRecordId);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);
  const printTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedRecordId(initialSelectedRecordId);
  }, [initialSelectedRecordId]);

  useEffect(() => {
    return () => {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
    };
  }, []);

  const activeRecords = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return records.filter((r) => {
      if (r.deleted) return false;
      if (unitFilter !== 'ทั้งหมด' && r.operationalUnit !== unitFilter) return false;
      if (!q) return true;
      const haystack = [
        r.fullName,
        r.phone,
        r.operationalUnit,
        r.vulnerabilityNarrative,
        r.partnerAgency,
        ...r.vulnerabilities,
        ...ONE_PLAN_ASPECT_META.flatMap((m) => [
          r.onePlan[m.key].currentSituation,
          r.onePlan[m.key].developmentNeed,
          ...(r.onePlan[m.key].partners || []),
        ]),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, unitFilter, searchText]);

  const displayRecords = useMemo(() => {
    if (selectedRecordId === 'ALL') return activeRecords;
    const found = activeRecords.filter((r) => r.id === selectedRecordId);
    return found.length > 0 ? found : activeRecords;
  }, [activeRecords, selectedRecordId]);

  const handlePrint = () => {
    setPrintBlockedNotice(false);
    let didPrintStart = false;
    const onBeforePrint = () => {
      didPrintStart = true;
      setPrintBlockedNotice(false);
    };
    window.addEventListener('beforeprint', onBeforePrint);
    try {
      window.print();
    } catch {
      if (window.self !== window.top) {
        setPrintBlockedNotice(true);
      }
    }
    if (printTimerRef.current !== null) {
      window.clearTimeout(printTimerRef.current);
    }
    printTimerRef.current = window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!didPrintStart && window.self !== window.top) {
        setPrintBlockedNotice(true);
      }
    }, 450);
  };

  const handleExportWord = async () => {
    if (displayRecords.length === 0 || isExportingWord) return;
    setIsExportingWord(true);
    try {
      await exportOnePlanToWord(displayRecords);
    } finally {
      setIsExportingWord(false);
    }
  };

  return (
    <div className="space-y-5 print-container">
      {/* Pastel Control Bar (Hidden when printing) */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-emerald-300 bg-gradient-to-r from-[#CBEFD9] via-[#D2E8FE] to-[#CCEFE5] p-5 shadow-xs lg:flex-row lg:items-center no-print">
        <div>
          <p className="text-xs font-semibold text-emerald-950/85">
            สรุปข้อมูลสถานการณ์ครัวเรือนยากจนข้ามรุ่น 7 ด้าน · อำเภอสะเดา จังหวัดสงขลา
          </p>
          <h1 className="mt-0.5 text-xl font-bold text-slate-950">
            รายงาน One Plan 7 ด้าน (ดึงข้อมูลจากแบบสำรวจอัตโนมัติ)
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อ หรือคำใน One Plan..."
              className="w-52 rounded-lg border border-emerald-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) => {
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด');
              setSelectedRecordId('ALL');
            }}
            className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ทั้งหมด">ทุกพื้นที่</option>
            {OPERATIONAL_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={selectedRecordId}
            onChange={(e) => setSelectedRecordId(e.target.value)}
            className="max-w-52 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-teal-600 focus:outline-none"
          >
            <option value="ALL">แสดงทุกครัวเรือน ({activeRecords.length})</option>
            {activeRecords.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fullName || '(ไม่ระบุชื่อ)'} - {r.operationalUnit}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onExportExcel(displayRecords)}
            disabled={displayRecords.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#C7EED9] px-3.5 py-2 text-sm font-semibold text-emerald-950 hover:bg-[#B4E5CB] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="h-4 w-4 text-emerald-800" />
            ส่งออก Excel
          </button>

          <button
            type="button"
            onClick={handleExportWord}
            disabled={displayRecords.length === 0 || isExportingWord}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-[#C7E2FE] px-3.5 py-2 text-sm font-semibold text-sky-950 hover:bg-[#B2D6FC] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <FileText className="h-4 w-4 text-sky-800" />
            {isExportingWord ? 'กำลังสร้างไฟล์ Word...' : 'ส่งออก Word (.docx)'}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={displayRecords.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B2E8DA] px-3.5 py-2 text-sm font-bold text-teal-950 hover:bg-[#9DDFCE] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Printer className="h-4 w-4 text-teal-900" />
            พิมพ์รายงาน PDF ทันที
          </button>
        </div>
      </div>

      {printBlockedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-[#FFF5DF] px-4 py-3 text-xs text-amber-950 no-print">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">
                หน้าต่างพรีวิวในโหมดแก้ไขจำกัดคำสั่งพิมพ์ของเบราว์เซอร์ (Iframe Sandbox)
              </p>
              <p className="mt-0.5 text-amber-900">
                กรุณาเปิดแอปในแท็บเบราว์เซอร์ใหม่โดยตรง (หรือเปิดผ่านลิงก์ที่ Deploy แล้ว) เพื่อกดพิมพ์ PDF ทันที หรือดาวน์โหลดเป็นไฟล์ Word (.docx) เพื่อปรับแก้และสั่งพิมพ์ได้เลย
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={typeof window !== 'undefined' ? window.location.href : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#0D5C63] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#094349]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              เปิดแท็บใหม่เพื่อพิมพ์ PDF
            </a>
            <button
              type="button"
              onClick={handleExportWord}
              className="whitespace-nowrap rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
            >
              ดาวน์โหลด Word (.docx)
            </button>
            <button
              type="button"
              onClick={() => setPrintBlockedNotice(false)}
              className="whitespace-nowrap rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              ปิดแจ้งเตือน
            </button>
          </div>
        </div>
      )}

      {displayRecords.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ไม่พบข้อมูลครัวเรือนที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : (
        <div className="space-y-8">
          {displayRecords.map((record, recIndex) => {
            const prefix =
              record.titlePrefix === 'อื่นๆ'
                ? record.customTitlePrefix
                : record.titlePrefix;
            const addrLine = [
              record.address.houseNo,
              record.address.moo ? `ม.${record.address.moo}` : '',
              record.address.subDistrict ? `ต.${record.address.subDistrict}` : '',
              record.operationalUnit,
            ]
              .filter(Boolean)
              .join(' ');
            const filledAspectsCount = ONE_PLAN_ASPECT_META.filter(
              (m) =>
                record.onePlan[m.key].currentSituation.trim() ||
                record.onePlan[m.key].developmentNeed.trim()
            ).length;

            return (
              <article
                key={record.id}
                className={`rounded-xl border border-slate-300 bg-white print:overflow-visible print:rounded-none print:border-slate-700 ${
                  recIndex > 0 ? 'print-break-before' : ''
                }`}
              >
                {/* Report Header matching reference image in soft pastel peach */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-slate-300 bg-[#FAD5B5] px-5 py-3 print:rounded-none print:bg-slate-100">
                  <h2 className="text-base font-bold text-slate-950 sm:text-lg">
                    สรุปข้อมูลสถานการณ์ครัวเรือนยากจนข้ามรุ่น 7 ด้าน ใช้ข้อมูล One Plan
                  </h2>
                  <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-900">
                    <span
                      className={`rounded border px-2 py-0.5 font-bold tabular-nums no-print ${
                        filledAspectsCount < 7
                          ? 'border-amber-400 bg-[#FCE5B5] text-amber-950'
                          : 'border-emerald-400 bg-[#C7EEDB] text-emerald-950'
                      }`}
                    >
                      บันทึกแล้ว {filledAspectsCount}/7 ด้าน
                    </span>
                    <span>
                      หน่วยดำเนินการ: <strong>{record.operationalUnit}</strong> อ.สะเดา จ.สงขลา
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditRecord(record, 'general')}
                      className="inline-flex items-center gap-1 rounded-md border border-teal-400 bg-[#C7EFE4] px-2.5 py-1 text-xs font-bold text-teal-950 hover:bg-[#B3E5D7] no-print cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      แก้ไขเคสนี้
                    </button>
                  </div>
                </div>

                <div className="border-b border-slate-200 bg-slate-50/70 p-3 no-print">
                  <PersonSectionSwitcher
                    record={record}
                    currentSection="oneplan"
                    onOpenSurvey={() => onEditRecord(record, 'general')}
                    onOpenOnePlan={() => onEditRecord(record, 'oneplan')}
                    onOpenCareerPlan={() => onOpenCareerPlan?.(record)}
                    onOpenHousehold={() => onOpenHousehold?.(record)}
                  />
                </div>

                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-[#DAEAF8] text-center font-bold text-slate-950 print:bg-slate-50">
                        <th className="w-[19%] border border-slate-300 px-3 py-2.5">
                          ผู้ร่วมเรียนรู้
                        </th>
                        <th className="w-[21%] border border-slate-300 px-3 py-2.5">
                          บริบทความเปราะบาง
                        </th>
                        <th className="w-[14%] border border-slate-300 px-3 py-2.5">
                          ประเด็น
                        </th>
                        <th className="w-[22%] border border-slate-300 px-3 py-2.5">
                          สถานการณ์ปัจจุบัน
                        </th>
                        <th className="w-[24%] border border-slate-300 px-3 py-2.5">
                          ความต้องการ / สิ่งที่ต้องพัฒนา และภาคี
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {ONE_PLAN_ASPECT_META.map((aspect, idx) => {
                        const aspectData = record.onePlan[aspect.key];
                        const missingSituation = !aspectData.currentSituation.trim();
                        const missingNeed = !aspectData.developmentNeed.trim();
                        return (
                          <tr key={aspect.key} className="align-top">
                            {idx === 0 && (
                              <td
                                rowSpan={7}
                                className="border border-slate-300 p-3 text-xs leading-relaxed text-slate-800"
                              >
                                <div className="space-y-1.5">
                                  <p>
                                    <strong>ชื่อ:</strong>{' '}
                                    <span className="inline-block rounded-md border border-teal-300 border-l-4 border-l-teal-600 bg-gradient-to-r from-[#C9EFE5] to-[#CFE8FE] px-2 py-0.5 font-bold text-teal-950 print:border-0 print:bg-transparent print:px-0">
                                      {prefix} {record.fullName || '-'}
                                    </span>
                                  </p>
                                  {record.learnerCharacteristic && (
                                    <p>
                                      <strong>ลักษณะผู้ร่วมเรียนรู้:</strong>{' '}
                                      {record.learnerCharacteristic}
                                      {record.learnerCharacteristic === 'ผู้พิการ' &&
                                      record.learnerDisabilityType
                                        ? ` (${record.learnerDisabilityType})`
                                        : record.learnerCharacteristicDetail
                                          ? ` (${record.learnerCharacteristicDetail})`
                                          : ''}
                                    </p>
                                  )}
                                  <p className="tabular-nums">
                                    <strong>อายุ:</strong>{' '}
                                    {record.age !== '' ? `${record.age} ปี` : '-'}
                                  </p>
                                  <p>
                                    <strong>ที่อยู่:</strong> {addrLine || '-'}
                                  </p>
                                  {record.housingType && (
                                    <p>
                                      <strong>ที่อยู่อาศัย:</strong>{' '}
                                      {record.housingType === 'อื่น ๆ' &&
                                      record.housingTypeOther
                                        ? record.housingTypeOther
                                        : record.housingType}
                                    </p>
                                  )}
                                  <p className="tabular-nums">
                                    <strong>เบอร์โทร:</strong>{' '}
                                    {record.phone || '-'}
                                  </p>
                                  <p>
                                    <strong>อาชีพหลัก:</strong>{' '}
                                    {record.hasMainOccupation
                                      ? record.mainOccupation ||
                                        record.mainOccupationCategory
                                      : 'ไม่มี'}
                                  </p>
                                  {record.hasSecondaryOccupation && (
                                    <p>
                                      <strong>อาชีพเสริม:</strong>{' '}
                                      {record.secondaryOccupation}
                                    </p>
                                  )}
                                  <p className="tabular-nums">
                                    <strong>รายได้ผู้ร่วมเรียนรู้:</strong>{' '}
                                    {record.learnerMonthlyIncome > 0
                                      ? `${record.learnerMonthlyIncome.toLocaleString()} บ./ด.`
                                      : 'ไม่มี'}
                                  </p>
                                  <p className="tabular-nums">
                                    <strong>สมาชิกครอบครัว:</strong>{' '}
                                    {record.householdMemberCount} คน
                                  </p>
                                  {record.mentorName && (
                                    <p>
                                      <strong>พี่เลี้ยง:</strong>{' '}
                                      {record.mentorName}
                                    </p>
                                  )}
                                </div>
                              </td>
                            )}

                            {idx === 0 && (
                              <td
                                rowSpan={7}
                                className="border border-slate-300 p-3 text-xs leading-relaxed text-slate-800"
                              >
                                <div className="space-y-2">
                                  <div className="space-y-1 border-b border-slate-200 pb-2">
                                    {READINESS_LEVELS.map((lvl) => {
                                      const checked =
                                        record.readinessLevel === lvl;
                                      return (
                                        <div
                                          key={lvl}
                                          className="flex items-center gap-2"
                                        >
                                          <span
                                            className={`inline-flex h-4 w-4 items-center justify-center border text-[11px] font-bold ${
                                              checked
                                                ? 'border-[#0D5C63] bg-[#0D5C63] text-white'
                                                : 'border-slate-400 bg-white text-transparent'
                                            }`}
                                          >
                                            ✓
                                          </span>
                                          <span
                                            className={
                                              checked
                                                ? 'font-bold text-slate-900'
                                                : 'text-slate-600'
                                            }
                                          >
                                            {lvl}
                                          </span>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  <div>
                                    <p className="font-semibold text-slate-900">
                                      ความเปราะบาง (สูงสุด 3 ข้อ):
                                    </p>
                                    {record.vulnerabilities.length === 0 ? (
                                      <p className="font-medium text-amber-800">- ยังไม่ระบุ -</p>
                                    ) : (
                                      <ul className="mt-1 space-y-0.5 text-rose-800 font-medium">
                                        {record.vulnerabilities.map((v) => (
                                          <li key={v}>• {v}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>

                                  {record.hasDependents &&
                                    record.dependentTypes &&
                                    record.dependentTypes.length > 0 && (
                                      <div>
                                        <p className="font-semibold text-slate-900">
                                          ภาระพึ่งพิงในครัวเรือน:
                                        </p>
                                        <ul className="mt-0.5 space-y-0.5 text-[11px] text-slate-700">
                                          {record.dependentTypes.map((d) => (
                                            <li key={d}>• {d}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}

                                  {record.vulnerabilityNarrative && (
                                    <div>
                                      <p className="font-semibold text-slate-900">
                                        อธิบายบริบท:
                                      </p>
                                      <p className="whitespace-pre-line text-slate-700">
                                        {record.vulnerabilityNarrative}
                                      </p>
                                    </div>
                                  )}

                                  {record.hasChildren &&
                                    record.children.length > 0 && (
                                      <div className="border-t border-slate-200 pt-2">
                                        <p className="font-semibold text-slate-900">
                                          สถานการณ์บุตร ({record.children.length} คน):
                                        </p>
                                        <ul className="mt-1 space-y-1 text-[11px] text-slate-700">
                                          {record.children.map((c, ci) => (
                                            <li key={c.id}>
                                              บุตรคนที่ {ci + 1} ({c.gender},{' '}
                                              {c.age !== '' ? `${c.age} ปี` : c.ageGroup}
                                              ): {c.educationStatus} —{' '}
                                              {c.situation || '-'}
                                            </li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                </div>
                              </td>
                            )}

                            <td className="border border-slate-300 bg-[#E6EFF8] px-3 py-2.5 font-bold text-slate-950 print:bg-slate-50">
                              {aspect.number}.{aspect.label}
                            </td>
                            <td
                              className={`border border-slate-300 px-3 py-2.5 text-xs leading-relaxed whitespace-pre-line print:bg-white ${
                                missingSituation
                                  ? 'bg-[#FDEFD2] text-amber-950'
                                  : 'text-slate-900'
                              }`}
                            >
                              {aspectData.currentSituation || (
                                <span className="font-semibold text-amber-900 print:text-slate-400">
                                  - ยังไม่ได้บันทึกสถานการณ์ -
                                </span>
                              )}
                            </td>
                            <td
                              className={`border border-slate-300 px-3 py-2.5 text-xs leading-relaxed whitespace-pre-line print:bg-white ${
                                missingNeed
                                  ? 'bg-[#FDEFD2] text-amber-950'
                                  : 'text-slate-900'
                              }`}
                            >
                              <div>
                                {aspectData.developmentNeed || (
                                  <span className="font-medium text-amber-800 print:text-slate-400">
                                    - ยังไม่ได้ระบุความต้องการ -
                                  </span>
                                )}
                              </div>
                              {aspectData.partners && aspectData.partners.length > 0 && (
                                <div className="mt-1.5 border-t border-slate-200/80 pt-1 text-[11px] font-medium text-teal-800">
                                  <strong>ภาคี:</strong> {aspectData.partners.join(', ')}
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

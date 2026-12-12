import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Home,
  Link2,
  Printer,
  Search,
  Users,
} from 'lucide-react';
import {
  HouseholdReportPreset,
  ONE_PLAN_ASPECT_META,
  OPERATIONAL_UNITS,
  OperationalUnit,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';
import {
  HouseholdUnit,
  buildHouseholdUnits,
  formatLearnerFullName,
} from '../utils/householdGrouping';
import { exportHouseholdsToWord } from '../utils/wordExport';

type HouseholdTypeFilter = 'ALL' | 'LINKED_PAIR' | 'SINGLE';

interface HouseholdReportViewProps {
  records: SurveyRecord[];
  drillPreset?: HouseholdReportPreset | null;
  onEditRecord: (record: SurveyRecord) => void;
  onOpenLinkModal: (learnerId?: string) => void;
  onExportExcel: (households: HouseholdUnit[]) => void;
}

export const HouseholdReportView: React.FC<HouseholdReportViewProps> = ({
  records,
  drillPreset = null,
  onEditRecord,
  onOpenLinkModal,
  onExportExcel,
}) => {
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>(
    drillPreset?.unitFilter || 'ทั้งหมด'
  );
  const [typeFilter, setTypeFilter] = useState<HouseholdTypeFilter>(
    drillPreset?.typeFilter || 'ALL'
  );
  const [searchText, setSearchText] = useState('');
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);
  const printTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!drillPreset) return;
    setUnitFilter(drillPreset.unitFilter ?? 'ทั้งหมด');
    setTypeFilter(drillPreset.typeFilter ?? 'ALL');
  }, [drillPreset?.nonce]);

  useEffect(() => {
    return () => {
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
    };
  }, []);

  const allHouseholds = useMemo(() => buildHouseholdUnits(records), [records]);

  const filteredHouseholds = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allHouseholds.filter((hh) => {
      if (
        unitFilter !== 'ทั้งหมด' &&
        hh.memberA.operationalUnit !== unitFilter &&
        hh.memberB?.operationalUnit !== unitFilter
      ) {
        return false;
      }
      if (typeFilter === 'LINKED_PAIR' && !hh.isLinkedPair) return false;
      if (typeFilter === 'SINGLE' && hh.isLinkedPair) return false;
      if (!q) return true;
      const haystack = [
        hh.memberA.fullName,
        hh.memberA.phone,
        hh.memberA.operationalUnit,
        hh.memberA.address.houseNo,
        hh.memberA.address.moo,
        hh.memberA.address.subDistrict,
        hh.memberB?.fullName || '',
        hh.memberB?.phone || '',
        hh.relationLabel,
        ...hh.vulnerabilities,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allHouseholds, unitFilter, typeFilter, searchText]);

  const kpis = useMemo(() => {
    const totalHouseholds = filteredHouseholds.length;
    const linkedPairs = filteredHouseholds.filter((h) => h.isLinkedPair).length;
    const singles = totalHouseholds - linkedPairs;
    const totalLearners = filteredHouseholds.reduce(
      (sum, h) => sum + (h.isLinkedPair ? 2 : 1),
      0
    );
    const totalMembers = filteredHouseholds.reduce(
      (sum, h) => sum + h.householdMemberCount,
      0
    );
    const totalIncome = filteredHouseholds.reduce(
      (sum, h) => sum + h.householdMonthlyIncome,
      0
    );
    const avgIncome =
      totalHouseholds > 0 ? Math.round(totalIncome / totalHouseholds) : 0;
    const vulnerableCount = filteredHouseholds.filter(
      (h) => h.vulnerabilities.length > 0 || h.hasDependents
    ).length;

    return {
      totalHouseholds,
      linkedPairs,
      singles,
      totalLearners,
      totalMembers,
      avgIncome,
      vulnerableCount,
    };
  }, [filteredHouseholds]);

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
    if (filteredHouseholds.length === 0 || isExportingWord) return;
    setIsExportingWord(true);
    try {
      await exportHouseholdsToWord(filteredHouseholds);
    } finally {
      setIsExportingWord(false);
    }
  };

  return (
    <div className="space-y-5 print-container">
      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 no-print">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs text-slate-500">
              รายงานผลข้อมูลระดับครัวเรือน (ไม่นับซ้ำ · 1 ครัวเรือนมีผู้ร่วมเรียนรู้ไม่เกิน 2 คน) · อำเภอสะเดา จังหวัดสงขลา
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-slate-900">
              รายงานข้อมูลระดับครัวเรือน
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLinkModal()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D5C63] bg-teal-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0D5C63] hover:bg-teal-100 whitespace-nowrap cursor-pointer"
            >
              <Link2 className="h-4 w-4" />
              การเชื่อมโยงครัวเรือน
            </button>

            <button
              type="button"
              onClick={() => onExportExcel(filteredHouseholds)}
              disabled={filteredHouseholds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4" />
              ส่งออก Excel
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              disabled={filteredHouseholds.length === 0 || isExportingWord}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              {isExportingWord ? 'กำลังสร้างไฟล์ Word...' : 'ส่งออก Word (.docx)'}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={filteredHouseholds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-3.5 py-2 text-xs sm:text-sm font-medium text-white hover:bg-[#094349] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              พิมพ์ PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อผู้ร่วมเรียนรู้ เบอร์โทร ที่อยู่ หรือความเปราะบาง..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
          >
            <option value="ทั้งหมด">ทุกพื้นที่ใน อ.สะเดา</option>
            {OPERATIONAL_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as HouseholdTypeFilter)
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0D5C63] focus:outline-none"
          >
            <option value="ALL">ทุกประเภทครัวเรือน ({allHouseholds.length})</option>
            <option value="LINKED_PAIR">
              เฉพาะครัวเรือนที่เชื่อมโยง 2 คน ({allHouseholds.filter((h) => h.isLinkedPair).length})
            </option>
            <option value="SINGLE">
              เฉพาะครัวเรือนเดี่ยว 1 คน ({allHouseholds.filter((h) => !h.isLinkedPair).length})
            </option>
          </select>
        </div>
      </div>

      {printBlockedNotice && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 no-print">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">
                หน้าต่างพรีวิวในโหมดแก้ไขจำกัดคำสั่งพิมพ์ของเบราว์เซอร์ (Iframe Sandbox)
              </p>
              <p className="mt-0.5 text-amber-900">
                สามารถกดเปิดแอปในแท็บเบราว์เซอร์ใหม่โดยตรงเพื่อสั่งพิมพ์ PDF หรือดาวน์โหลดเป็นไฟล์ Word (.docx) เพื่อส่งต่อ/แก้ไข/พิมพ์ได้ทันที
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
              className="whitespace-nowrap rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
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

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-2">
        <h2 className="text-lg font-bold">
          รายงานข้อมูลระดับครัวเรือน — อำเภอสะเดา จังหวัดสงขลา
        </h2>
        <p className="text-xs text-slate-700 tabular-nums">
          รวม {kpis.totalHouseholds} ครัวเรือน (เชื่อมโยง 2 คน: {kpis.linkedPairs} ครัวเรือน · เดี่ยว: {kpis.singles} ครัวเรือน) จากผู้ร่วมเรียนรู้ {kpis.totalLearners} คน
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>จำนวนครัวเรือนรวม</span>
            <Home className="h-4 w-4 text-[#0D5C63]" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-[#0D5C63] tabular-nums">
            {kpis.totalHouseholds}{' '}
            <span className="font-sans text-sm font-medium text-slate-600">
              ครัวเรือน
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            เชื่อมโยง 2 คน: {kpis.linkedPairs} · เดี่ยว 1 คน: {kpis.singles} (ผู้ร่วมเรียนรู้ {kpis.totalLearners} คน)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>สมาชิกในครัวเรือนรวม (ไม่นับซ้ำ)</span>
            <Users className="h-4 w-4 text-[#0D5C63]" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.totalMembers}{' '}
            <span className="font-sans text-sm font-medium text-slate-600">
              คน
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            คำนวณจากฐานข้อมูลระดับครัวเรือน
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            รายได้เฉลี่ยระดับครัวเรือน / เดือน
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {kpis.avgIncome.toLocaleString()}{' '}
            <span className="font-sans text-sm font-medium text-slate-600">
              บ./ด.
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
            เฉลี่ยต่อปี {(kpis.avgIncome * 12).toLocaleString()} บาท/ครัวเรือน
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            ครัวเรือนที่มีความเปราะบาง / พึ่งพิง
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-700 tabular-nums">
            {kpis.vulnerableCount}{' '}
            <span className="font-sans text-sm font-medium text-slate-600">
              ครัวเรือน
            </span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            รวมทุกประเด็นความเปราะบางในบ้าน
          </p>
        </div>
      </div>

      {/* Household Table */}
      {filteredHouseholds.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ไม่พบข้อมูลครัวเรือนที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-700">
                <tr>
                  <th className="w-[18%] px-4 py-3 font-semibold">
                    ครัวเรือน / พื้นที่ / ประเภท
                  </th>
                  <th className="w-[28%] px-3 py-3 font-semibold">
                    ผู้ร่วมเรียนรู้ในครัวเรือน (ไม่เกิน 2 คน)
                  </th>
                  <th className="w-[24%] px-3 py-3 font-semibold">
                    การเงิน & ความเปราะบางระดับครัวเรือน
                  </th>
                  <th className="w-[30%] px-3 py-3 font-semibold">
                    ความต้องการพัฒนา (One Plan & แผนอาชีพ)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 align-top">
                {filteredHouseholds.map((hh, idx) => {
                  const learners = hh.memberB ? [hh.memberA, hh.memberB] : [hh.memberA];
                  const addr = [
                    hh.memberA.address.houseNo,
                    hh.memberA.address.moo ? `ม.${hh.memberA.address.moo}` : '',
                    hh.memberA.address.subDistrict
                      ? `ต.${hh.memberA.address.subDistrict}`
                      : '',
                    hh.operationalUnit,
                  ]
                    .filter(Boolean)
                    .join(' ');

                  return (
                    <tr key={hh.householdKey} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 space-y-1.5">
                        <div className="font-bold text-slate-900 tabular-nums">
                          ครัวเรือนที่ {idx + 1}
                        </div>
                        <div
                          className={`font-semibold ${
                            hh.isLinkedPair ? 'text-[#0D5C63]' : 'text-slate-600'
                          }`}
                        >
                          {hh.isLinkedPair
                            ? `เชื่อมโยง 2 ผู้ร่วมเรียนรู้${hh.relationLabel ? ` (${hh.relationLabel})` : ''}`
                            : 'ครัวเรือนเดี่ยว (1 ผู้ร่วมเรียนรู้)'}
                        </div>
                        <div className="text-slate-600">{addr || '-'}</div>
                        <div className="text-slate-700 tabular-nums">
                          สมาชิกในบ้านรวม:{' '}
                          <strong className="text-slate-900">
                            {hh.householdMemberCount} คน
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenLinkModal(hh.memberA.id)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 no-print cursor-pointer"
                        >
                          <Link2 className="h-3 w-3 text-[#0D5C63]" />
                          {hh.isLinkedPair ? 'จัดการ/เปลี่ยนคู่เชื่อมโยง' : 'เชื่อมโยงผู้ร่วมเรียนรู้'}
                        </button>
                      </td>

                      <td className="px-3 py-3 space-y-2.5">
                        {learners.map((person, pIdx) => (
                          <div
                            key={person.id}
                            className={`${
                              pIdx > 0 ? 'border-t border-slate-200 pt-2' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <p className="font-bold text-slate-900">
                                  คนที่ {pIdx + 1}: {formatLearnerFullName(person)}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                                  อายุ {person.age !== '' ? `${person.age} ปี` : '-'} ·
                                  โทร {person.phone || '-'} · กลุ่ม{person.readinessLevel}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                                  อาชีพ:{' '}
                                  {person.hasMainOccupation
                                    ? person.mainOccupation ||
                                      person.mainOccupationCategory
                                    : 'ไม่มี'}{' '}
                                  · รายได้ส่วนตัว{' '}
                                  {person.learnerMonthlyIncome.toLocaleString()} บ./ด.
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => onEditRecord(person)}
                                title="แก้ไขข้อมูลผู้ร่วมเรียนรู้รายนี้"
                                className="shrink-0 rounded border border-slate-200 p-1 text-[#0D5C63] hover:bg-teal-50 no-print cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </td>

                      <td className="px-3 py-3 space-y-1.5">
                        <div className="tabular-nums text-slate-800">
                          <div>
                            <strong>รายได้ครัวเรือน:</strong>{' '}
                            {hh.householdMonthlyIncome.toLocaleString()} บ./ด.
                          </div>
                          <div>
                            <strong>รายจ่ายครัวเรือน:</strong>{' '}
                            {hh.householdMonthlyExpense.toLocaleString()} บ./ด.
                          </div>
                          <div className="text-rose-700">
                            <strong>หนี้สินรวมครัวเรือน:</strong>{' '}
                            {hh.householdDebt.toLocaleString()} บ.
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-1.5">
                          <span className="font-semibold text-slate-800">
                            ความเปราะบางในครัวเรือน:
                          </span>
                          {hh.vulnerabilities.length === 0 ? (
                            <p className="text-slate-400">- ไม่มีระบุ -</p>
                          ) : (
                            <ul className="mt-0.5 space-y-0.5 text-[11px] text-rose-700">
                              {hh.vulnerabilities.map((v) => (
                                <li key={v}>• {v}</li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {hh.hasDependents && hh.dependentTypes.length > 0 && (
                          <div className="text-[11px] text-slate-600">
                            <strong>ภาระพึ่งพิง:</strong>{' '}
                            {hh.dependentTypes.join(', ')}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 space-y-2">
                        {learners.map((person, pIdx) => {
                          const cp = normalizeCareerPlan(person.careerPlan);
                          const onePlanNeeds = ONE_PLAN_ASPECT_META.filter((m) =>
                            person.onePlan[m.key].developmentNeed.trim()
                          ).map(
                            (m) =>
                              `${m.label}: ${person.onePlan[m.key].developmentNeed}`
                          );
                          return (
                            <div
                              key={person.id}
                              className={`${
                                pIdx > 0 ? 'border-t border-slate-200 pt-1.5' : ''
                              }`}
                            >
                              {learners.length > 1 && (
                                <p className="font-bold text-[#0D5C63]">
                                  [{formatLearnerFullName(person)}]
                                </p>
                              )}
                              {cp.desiredOccupations.length > 0 && (
                                <p className="text-[11px] text-slate-700">
                                  <strong>แผนอาชีพ:</strong>{' '}
                                  {cp.desiredOccupations
                                    .map((x) =>
                                      x.detail ? `${x.item} (${x.detail})` : x.item
                                    )
                                    .join(', ')}
                                </p>
                              )}
                              {cp.developmentNeeds.length > 0 && (
                                <p className="text-[11px] text-slate-700">
                                  <strong>พัฒนาทักษะ/ปัจจัย:</strong>{' '}
                                  {cp.developmentNeeds
                                    .map((x) =>
                                      x.detail ? `${x.item} (${x.detail})` : x.item
                                    )
                                    .join(', ')}
                                </p>
                              )}
                              {onePlanNeeds.length > 0 && (
                                <p className="text-[11px] text-slate-600">
                                  <strong>One Plan:</strong>{' '}
                                  {onePlanNeeds.slice(0, 3).join(' | ')}
                                  {onePlanNeeds.length > 3
                                    ? ` (+อีก ${onePlanNeeds.length - 3} ด้าน)`
                                    : ''}
                                </p>
                              )}
                              {cp.desiredOccupations.length === 0 &&
                                cp.developmentNeeds.length === 0 &&
                                onePlanNeeds.length === 0 && (
                                  <span className="text-slate-400">
                                    - ยังไม่ระบุความต้องการพัฒนา -
                                  </span>
                                )}
                            </div>
                          );
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

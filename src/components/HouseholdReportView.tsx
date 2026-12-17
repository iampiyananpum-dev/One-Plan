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
import { FormSectionTabId } from './SurveyForm';
import { PersonSectionSwitcher } from './PersonSectionSwitcher';

type HouseholdTypeFilter = 'ALL' | 'LINKED_PAIR' | 'SINGLE';

interface HouseholdReportViewProps {
  records: SurveyRecord[];
  drillPreset?: HouseholdReportPreset | null;
  onEditRecord: (record: SurveyRecord, initialTab?: FormSectionTabId) => void;
  onOpenOnePlan?: (record: SurveyRecord) => void;
  onOpenCareerPlan?: (record: SurveyRecord) => void;
  onOpenLinkModal: (learnerId?: string) => void;
  onExportExcel: (households: HouseholdUnit[]) => void;
}

export const HouseholdReportView: React.FC<HouseholdReportViewProps> = ({
  records,
  drillPreset = null,
  onEditRecord,
  onOpenOnePlan,
  onOpenCareerPlan,
  onOpenLinkModal,
  onExportExcel,
}) => {
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>(
    drillPreset?.unitFilter || 'ทั้งหมด'
  );
  const [typeFilter, setTypeFilter] = useState<HouseholdTypeFilter>(
    drillPreset?.typeFilter || 'ALL'
  );
  const [searchText, setSearchText] = useState(drillPreset?.searchText || '');
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);
  const printTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!drillPreset) return;
    setUnitFilter(drillPreset.unitFilter ?? 'ทั้งหมด');
    setTypeFilter(drillPreset.typeFilter ?? 'ALL');
    setSearchText(drillPreset.searchText ?? '');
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
      {/* Pastel Header & Controls */}
      <div className="rounded-xl border border-indigo-300 bg-gradient-to-r from-[#D6DEFE] via-[#E3D7FE] to-[#CEE8FE] p-5 space-y-4 shadow-xs no-print">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold text-indigo-950/85">
              รายงานผลข้อมูลระดับครัวเรือน (ไม่นับซ้ำ · 1 ครัวเรือนมีผู้ร่วมเรียนรู้ไม่เกิน 2 คน) · อำเภอสะเดา จังหวัดสงขลา
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-slate-950">
              รายงานข้อมูลระดับครัวเรือน
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLinkModal()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-[#DCD6FE] px-3.5 py-2 text-xs sm:text-sm font-semibold text-indigo-950 hover:bg-[#CEC5FC] whitespace-nowrap cursor-pointer"
            >
              <Link2 className="h-4 w-4 text-indigo-800" />
              การเชื่อมโยงครัวเรือน
            </button>

            <button
              type="button"
              onClick={() => onExportExcel(filteredHouseholds)}
              disabled={filteredHouseholds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#C7EED9] px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-[#B4E5CB] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-800" />
              ส่งออก Excel
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              disabled={filteredHouseholds.length === 0 || isExportingWord}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-[#C7E2FE] px-3.5 py-2 text-xs sm:text-sm font-semibold text-sky-950 hover:bg-[#B2D6FC] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-4 w-4 text-sky-800" />
              {isExportingWord ? 'กำลังสร้างไฟล์ Word...' : 'ส่งออก Word (.docx)'}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={filteredHouseholds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-[#BFECE0] px-3.5 py-2 text-xs sm:text-sm font-semibold text-teal-950 hover:bg-[#AAE2D3] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4 text-teal-900" />
              พิมพ์ PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-indigo-200/60 pt-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อผู้ร่วมเรียนรู้ เบอร์โทร ที่อยู่ หรือความเปราะบาง..."
              className="w-full rounded-lg border border-indigo-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
            }
            className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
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
            className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-[#FFF5DF] px-4 py-3 text-xs text-amber-950 no-print">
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

      {/* Print Header */}
      <div className="hidden print:block border-b-2 border-slate-800 pb-2">
        <h2 className="text-lg font-bold">
          รายงานข้อมูลระดับครัวเรือน — อำเภอสะเดา จังหวัดสงขลา
        </h2>
        <p className="text-xs text-slate-700 tabular-nums">
          รวม {kpis.totalHouseholds} ครัวเรือน (เชื่อมโยง 2 คน: {kpis.linkedPairs} ครัวเรือน · เดี่ยว: {kpis.singles} ครัวเรือน) จากผู้ร่วมเรียนรู้ {kpis.totalLearners} คน
        </p>
      </div>

      {/* Single-household 4-section quick switcher */}
      {filteredHouseholds.length === 1 && (
        <PersonSectionSwitcher
          record={filteredHouseholds[0].memberA}
          currentSection="household"
          onOpenSurvey={() => onEditRecord(filteredHouseholds[0].memberA, 'general')}
          onOpenOnePlan={() => onOpenOnePlan?.(filteredHouseholds[0].memberA)}
          onOpenCareerPlan={() => onOpenCareerPlan?.(filteredHouseholds[0].memberA)}
          onOpenHousehold={() => {}}
        />
      )}

      {/* Pastel KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-indigo-300 bg-[#DAE1FE] p-4 shadow-xs print:bg-white print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-bold text-indigo-950">
            <span>จำนวนครัวเรือนรวม</span>
            <Home className="h-4 w-4 text-indigo-800" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-indigo-950 tabular-nums">
            {kpis.totalHouseholds}{' '}
            <span className="font-sans text-sm font-semibold text-indigo-900">
              ครัวเรือน
            </span>
          </p>
          <p className="mt-1 text-[11px] font-medium text-indigo-950/85 tabular-nums">
            เชื่อมโยง 2 คน: {kpis.linkedPairs} · เดี่ยว 1 คน: {kpis.singles} (ผู้ร่วมเรียนรู้ {kpis.totalLearners} คน)
          </p>
        </div>

        <div className="rounded-xl border border-sky-300 bg-[#CFE7FE] p-4 shadow-xs print:bg-white print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-bold text-sky-950">
            <span>สมาชิกในครัวเรือนรวม (ไม่นับซ้ำ)</span>
            <Users className="h-4 w-4 text-sky-800" />
          </div>
          <p className="mt-1 font-mono text-2xl font-bold text-sky-950 tabular-nums">
            {kpis.totalMembers}{' '}
            <span className="font-sans text-sm font-semibold text-sky-900">
              คน
            </span>
          </p>
          <p className="mt-1 text-[11px] font-medium text-sky-950/85">
            คำนวณจากฐานข้อมูลระดับครัวเรือน
          </p>
        </div>

        <div className="rounded-xl border border-emerald-300 bg-[#CBF0DC] p-4 shadow-xs print:bg-white print:border-slate-300">
          <p className="text-xs font-bold text-emerald-950">
            รายได้เฉลี่ยระดับครัวเรือน / เดือน
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-950 tabular-nums">
            {kpis.avgIncome.toLocaleString()}{' '}
            <span className="font-sans text-sm font-semibold text-emerald-900">
              บ./ด.
            </span>
          </p>
          <p className="mt-1 text-[11px] font-medium text-emerald-950/85 tabular-nums">
            เฉลี่ยต่อปี {(kpis.avgIncome * 12).toLocaleString()} บาท/ครัวเรือน
          </p>
        </div>

        <div className="rounded-xl border border-rose-300 bg-[#FADBE4] p-4 shadow-xs print:bg-white print:border-slate-300">
          <p className="text-xs font-bold text-rose-950">
            ครัวเรือนที่มีความเปราะบาง / พึ่งพิง
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-rose-950 tabular-nums">
            {kpis.vulnerableCount}{' '}
            <span className="font-sans text-sm font-semibold text-rose-900">
              ครัวเรือน
            </span>
          </p>
          <p className="mt-1 text-[11px] font-medium text-rose-950/85">
            รวมทุกประเด็นความเปราะบางในบ้าน
          </p>
        </div>
      </div>

      {/* Household Table */}
      {filteredHouseholds.length === 0 ? (
        <div className="rounded-xl border border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
          ไม่พบข้อมูลครัวเรือนที่ตรงกับเงื่อนไขการค้นหา
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-indigo-300 bg-white shadow-xs print:border-slate-400">
          <div className="overflow-x-auto print:overflow-visible">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-indigo-300 bg-[#D3DFFE] text-indigo-950 print:bg-slate-100">
                <tr>
                  <th className="w-[18%] px-4 py-3 font-bold">
                    ครัวเรือน / พื้นที่ / ประเภท
                  </th>
                  <th className="w-[28%] px-3 py-3 font-bold">
                    ผู้ร่วมเรียนรู้ในครัวเรือน (ไม่เกิน 2 คน)
                  </th>
                  <th className="w-[24%] px-3 py-3 font-bold">
                    การเงิน & ความเปราะบางระดับครัวเรือน
                  </th>
                  <th className="w-[30%] px-3 py-3 font-bold">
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
                  const hasIncompletePlan = learners.some((person) => {
                    const cp = normalizeCareerPlan(person.careerPlan);
                    const hasOnePlan = ONE_PLAN_ASPECT_META.some(
                      (m) =>
                        person.onePlan[m.key].currentSituation.trim() ||
                        person.onePlan[m.key].developmentNeed.trim()
                    );
                    const hasCp =
                      cp.desiredOccupations.length > 0 ||
                      cp.existingCapitals.length > 0 ||
                      cp.developmentNeeds.length > 0;
                    return !hasOnePlan || !hasCp;
                  });

                  return (
                    <tr
                      key={hh.householdKey}
                      className={`print:bg-white ${
                        hh.isLinkedPair
                          ? 'bg-[#E7EFFE] hover:bg-[#D9E5FD]'
                          : hasIncompletePlan
                            ? 'bg-[#FDEFD5] hover:bg-[#FCE3B8]'
                            : 'hover:bg-slate-100/70'
                      }`}
                    >
                      <td className="px-4 py-3 space-y-1.5">
                        <div className="font-bold text-slate-950 tabular-nums">
                          ครัวเรือนที่ {idx + 1}
                        </div>
                        <div
                          className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${
                            hh.isLinkedPair
                              ? 'border-indigo-300 bg-[#D7E0FE] text-indigo-950'
                              : 'border-slate-300 bg-slate-100 text-slate-800'
                          }`}
                        >
                          {hh.isLinkedPair
                            ? `เชื่อมโยง 2 ผู้ร่วมเรียนรู้${hh.relationLabel ? ` (${hh.relationLabel})` : ''}`
                            : 'ครัวเรือนเดี่ยว (1 ผู้ร่วมเรียนรู้)'}
                        </div>
                        <div className="text-slate-700">{addr || '-'}</div>
                        <div className="text-slate-800 tabular-nums">
                          สมาชิกในบ้านรวม:{' '}
                          <strong className="text-slate-950">
                            {hh.householdMemberCount} คน
                          </strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenLinkModal(hh.memberA.id)}
                          className="mt-1 inline-flex items-center gap-1 rounded-md border border-indigo-300 bg-[#E1DCFE] px-2.5 py-1 text-[11px] font-bold text-indigo-950 hover:bg-[#D1C9FD] no-print cursor-pointer"
                        >
                          <Link2 className="h-3 w-3 text-indigo-800" />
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
                                <p className="font-bold text-slate-950">
                                  <span className="text-slate-700 font-semibold">
                                    คนที่ {pIdx + 1}:
                                  </span>{' '}
                                  <span className="inline-block rounded-md border border-indigo-300 border-l-4 border-l-indigo-600 bg-gradient-to-r from-[#D8DFFE] to-[#CEE9FE] px-2 py-0.5 font-bold text-indigo-950 print:border-0 print:bg-transparent print:px-0">
                                    {formatLearnerFullName(person)}
                                  </span>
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
                                onClick={() => onEditRecord(person, 'general')}
                                title="แก้ไขข้อมูลผู้ร่วมเรียนรู้รายนี้"
                                className="shrink-0 rounded border border-teal-200 bg-[#E8FAF5] p-1 text-teal-900 hover:bg-[#D2F2E9] no-print cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1 no-print">
                              <button
                                type="button"
                                onClick={() => onEditRecord(person, 'general')}
                                className="rounded border border-blue-200 bg-[#EFF5FF] px-2 py-0.5 text-[11px] font-semibold text-blue-900 hover:bg-blue-100 cursor-pointer"
                              >
                                ข้อมูลผู้ร่วมเรียนรู้
                              </button>
                              {onOpenOnePlan && (
                                <button
                                  type="button"
                                  onClick={() => onOpenOnePlan(person)}
                                  className="rounded border border-sky-200 bg-[#E0F2FE] px-2 py-0.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-200/70 cursor-pointer"
                                >
                                  One plan
                                </button>
                              )}
                              {onOpenCareerPlan && (
                                <button
                                  type="button"
                                  onClick={() => onOpenCareerPlan(person)}
                                  className="rounded border border-violet-200 bg-[#F3EAFF] px-2 py-0.5 text-[11px] font-semibold text-violet-900 hover:bg-violet-200/70 cursor-pointer"
                                >
                                  แผนพัฒนาอาชีพ
                                </button>
                              )}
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
                          <div className={hh.householdDebt > 0 ? 'font-semibold text-rose-700' : 'text-slate-600'}>
                            <strong>หนี้สินรวมครัวเรือน:</strong>{' '}
                            {hh.householdDebt.toLocaleString()} บ.
                          </div>
                        </div>

                        <div className="border-t border-slate-100 pt-1.5">
                          <span className="font-semibold text-slate-800">
                            ความเปราะบางในครัวเรือน:
                          </span>
                          {hh.vulnerabilities.length === 0 ? (
                            <p className="font-medium text-amber-800">- ยังไม่ระบุความเปราะบาง -</p>
                          ) : (
                            <ul className="mt-0.5 space-y-0.5 text-[11px] font-medium text-rose-800">
                              {hh.vulnerabilities.map((v) => (
                                <li key={v}>• {v}</li>
                              ))}
                            </ul>
                          )}
                        </div>

                        {hh.hasDependents && hh.dependentTypes.length > 0 && (
                          <div className="rounded border border-orange-200 bg-[#FFF2EA] px-2 py-1 text-[11px] text-orange-950">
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
                                <p className="font-bold text-indigo-900">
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
                                  <span className="inline-block rounded border border-amber-200 bg-[#FFF5DF] px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                    ยังไม่ระบุความต้องการพัฒนา / แผนอาชีพ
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

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  FileCheck2,
  FileText,
  Layers,
  Printer,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  CAREER_CAPITAL_GROUPS,
  CAREER_DEVELOPMENT_NEED_GROUPS,
  CAREER_OCCUPATION_GROUPS,
  CareerPlanData,
  CareerPlanPreset,
  OPERATIONAL_UNITS,
  OperationalUnit,
  SurveyRecord,
  generateCareerPlanSummary,
  normalizeCareerPlan,
} from '../types/survey';
import { SurveyDraft } from '../services/offlineStorage';
import { CareerPlanEditor } from './CareerPlanEditor';
import { FormSectionTabId } from './SurveyForm';
import { PersonSectionSwitcher } from './PersonSectionSwitcher';
import { exportCareerPlanToWord } from '../utils/wordExport';

type CareerViewMode = 'individual' | 'analytics';

interface CareerPlanViewProps {
  records: SurveyRecord[];
  drafts?: SurveyDraft[];
  initialSelectedRecordId?: string;
  drillPreset?: CareerPlanPreset | null;
  onAutoSaveCareerDraft?: (
    record: SurveyRecord,
    careerPlan: CareerPlanData,
    markActive?: boolean
  ) => string;
  onManualSaveCareerDraft?: (record: SurveyRecord, careerPlan: CareerPlanData) => string;
  onDiscardCareerDraft?: (recordId: string, onResetConfirmed: () => void) => void;
  onSaveCareerPlan: (recordId: string, careerPlan: CareerPlanData) => Promise<void>;
  onEditRecord?: (record: SurveyRecord, initialTab?: FormSectionTabId) => void;
  onOpenOnePlan?: (record: SurveyRecord) => void;
  onOpenHousehold?: (record: SurveyRecord) => void;
  onExportExcel: (filteredRecords: SurveyRecord[]) => void;
}

export const CareerPlanView: React.FC<CareerPlanViewProps> = ({
  records,
  drafts = [],
  initialSelectedRecordId,
  drillPreset = null,
  onAutoSaveCareerDraft,
  onManualSaveCareerDraft,
  onDiscardCareerDraft,
  onSaveCareerPlan,
  onEditRecord,
  onOpenOnePlan,
  onOpenHousehold,
  onExportExcel,
}) => {
  const [mode, setMode] = useState<CareerViewMode>(
    drillPreset?.mode || 'individual'
  );
  const [unitFilter, setUnitFilter] = useState<OperationalUnit | 'ทั้งหมด'>(
    drillPreset?.unitFilter || 'ทั้งหมด'
  );
  const [searchText, setSearchText] = useState(drillPreset?.searchText || '');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    initialSelectedRecordId || ''
  );
  const [analyticsDrillFilter, setAnalyticsDrillFilter] = useState<string>(
    drillPreset?.categoryFilter || 'ALL'
  );

  useEffect(() => {
    if (initialSelectedRecordId !== undefined) {
      setSelectedRecordId(initialSelectedRecordId);
    }
  }, [initialSelectedRecordId]);

  useEffect(() => {
    if (!drillPreset) return;
    if (drillPreset.mode) setMode(drillPreset.mode);
    setUnitFilter(drillPreset.unitFilter ?? 'ทั้งหมด');
    setAnalyticsDrillFilter(drillPreset.categoryFilter ?? 'ALL');
    setSearchText(drillPreset.searchText ?? '');
  }, [drillPreset?.nonce]);

  const [draftPlan, setDraftPlan] = useState<CareerPlanData>(() =>
    normalizeCareerPlan(null)
  );
  const [dirty, setDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [manualDraftToast, setManualDraftToast] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [printBlockedNotice, setPrintBlockedNotice] = useState(false);
  const printTimerRef = useRef<number | null>(null);
  const hasUserEditedRef = useRef(false);
  const didSaveOrDiscardRef = useRef(false);
  const draftPlanRef = useRef(draftPlan);
  draftPlanRef.current = draftPlan;
  const autoSaveFnRef = useRef(onAutoSaveCareerDraft);
  autoSaveFnRef.current = onAutoSaveCareerDraft;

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
      if (unitFilter !== 'ทั้งหมด' && r.operationalUnit !== unitFilter) {
        return false;
      }
      if (!q) return true;
      const cp = normalizeCareerPlan(r.careerPlan);
      const haystack = [
        r.fullName,
        r.phone,
        r.operationalUnit,
        r.mainOccupation,
        r.mentorName,
        cp.businessGoalSummary,
        ...cp.desiredOccupations.map((x) => `${x.category} ${x.item} ${x.detail}`),
        ...cp.existingCapitals.map((x) => `${x.category} ${x.item} ${x.detail}`),
        ...cp.developmentNeeds.map((x) => `${x.category} ${x.item} ${x.detail}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, unitFilter, searchText]);

  // Jump to individual mode only when initialSelectedRecordId explicitly changes
  useEffect(() => {
    if (
      initialSelectedRecordId &&
      activeRecords.some((r) => r.id === initialSelectedRecordId)
    ) {
      setSelectedRecordId(initialSelectedRecordId);
      setMode('individual');
    }
  }, [initialSelectedRecordId]);

  // Keep selectedRecordId valid and pointing to an active record
  useEffect(() => {
    if (
      activeRecords.length > 0 &&
      (!selectedRecordId || !activeRecords.some((r) => r.id === selectedRecordId))
    ) {
      setSelectedRecordId(activeRecords[0].id);
    }
  }, [activeRecords, selectedRecordId]);

  const selectedRecord = useMemo(
    () => activeRecords.find((r) => r.id === selectedRecordId) || null,
    [activeRecords, selectedRecordId]
  );
  const selectedRecordRef = useRef(selectedRecord);
  selectedRecordRef.current = selectedRecord;

  const draftMap = useMemo(
    () => new Map(drafts.map((d) => [d.record.id, d])),
    [drafts]
  );
  const currentRecordDraft = selectedRecord
    ? draftMap.get(selectedRecord.id) || null
    : null;

  const buildInitialPlanForRecord = (
    rec: SurveyRecord,
    existingDraft: SurveyDraft | null
  ): CareerPlanData => {
    const plan = normalizeCareerPlan(
      existingDraft ? existingDraft.record.careerPlan : rec.careerPlan
    );
    if (!existingDraft && plan.businessGoalSummary.trim() === '') {
      const auto = generateCareerPlanSummary(plan);
      if (auto) plan.businessGoalSummary = auto;
    }
    return plan;
  };

  const [loadedRecordId, setLoadedRecordId] = useState<string>('');
  if (selectedRecord && selectedRecord.id !== loadedRecordId) {
    const existingDraft = draftMap.get(selectedRecord.id) || null;
    setLoadedRecordId(selectedRecord.id);
    setDraftPlan(buildInitialPlanForRecord(selectedRecord, existingDraft));
    setDirty(false);
    setSaveToast('');
    setManualDraftToast(false);
    setDraftSavedAt(existingDraft ? existingDraft.savedAt : null);
    setRestoredDraftAt(existingDraft ? existingDraft.savedAt : null);
    hasUserEditedRef.current = false;
    didSaveOrDiscardRef.current = false;
  }

  const flushActiveCareerDraft = (markActive = true) => {
    if (
      hasUserEditedRef.current &&
      !didSaveOrDiscardRef.current &&
      selectedRecordRef.current &&
      autoSaveFnRef.current
    ) {
      const savedAt = autoSaveFnRef.current(
        selectedRecordRef.current,
        draftPlanRef.current,
        markActive
      );
      hasUserEditedRef.current = false;
      return savedAt;
    }
    return null;
  };

  const selectLearnerWithDraftFlush = (nextId: string) => {
    if (nextId !== selectedRecordId) {
      flushActiveCareerDraft(true);
    }
    setSelectedRecordId(nextId);
  };

  // Auto-save career plan draft 400ms after edits
  useEffect(() => {
    if (
      !hasUserEditedRef.current ||
      didSaveOrDiscardRef.current ||
      !selectedRecordRef.current ||
      !autoSaveFnRef.current
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        hasUserEditedRef.current &&
        !didSaveOrDiscardRef.current &&
        selectedRecordRef.current &&
        autoSaveFnRef.current
      ) {
        const savedAt = autoSaveFnRef.current(
          selectedRecordRef.current,
          draftPlanRef.current,
          true
        );
        setDraftSavedAt(savedAt);
        hasUserEditedRef.current = false;
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [draftPlan, dirty]);

  // Flush draft immediately when closing tab or leaving the view
  useEffect(() => {
    const handleBeforeUnload = () => {
      flushActiveCareerDraft(true);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushActiveCareerDraft(false);
    };
  }, []);

  const handlePlanChange = (next: CareerPlanData) => {
    didSaveOrDiscardRef.current = false;
    hasUserEditedRef.current = true;
    setDraftPlan(next);
    setDirty(true);
    setSaveToast('');
  };

  const handleManualDraftSave = () => {
    if (!selectedRecord) return;
    didSaveOrDiscardRef.current = false;
    hasUserEditedRef.current = false;
    const fn = onManualSaveCareerDraft || onAutoSaveCareerDraft;
    if (fn) {
      const savedAt = fn(selectedRecord, draftPlanRef.current);
      setDraftSavedAt(savedAt);
      setRestoredDraftAt(savedAt);
      setManualDraftToast(true);
      window.setTimeout(() => setManualDraftToast(false), 3000);
    }
  };

  const handleDiscardDraftClick = () => {
    if (!selectedRecord) return;
    const resetToSaved = () => {
      didSaveOrDiscardRef.current = true;
      hasUserEditedRef.current = false;
      setDraftPlan(buildInitialPlanForRecord(selectedRecord, null));
      setDirty(false);
      setDraftSavedAt(null);
      setRestoredDraftAt(null);
      setManualDraftToast(false);
      setSaveToast('');
    };
    if (onDiscardCareerDraft) {
      onDiscardCareerDraft(selectedRecord.id, resetToSaved);
    } else {
      resetToSaved();
    }
  };

  const handleSave = async () => {
    if (!selectedRecord || isSaving) return;
    didSaveOrDiscardRef.current = true;
    hasUserEditedRef.current = false;
    setIsSaving(true);
    try {
      await onSaveCareerPlan(selectedRecord.id, draftPlan);
      setDirty(false);
      setDraftSavedAt(null);
      setRestoredDraftAt(null);
      setManualDraftToast(false);
      setSaveToast('บันทึกแผนอาชีพและซิงค์ข้อมูลเรียบร้อยแล้ว');
    } finally {
      setIsSaving(false);
    }
  };

  const formattedDraftTime = draftSavedAt
    ? new Date(draftSavedAt).toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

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
    const targetRecords =
      mode === 'individual' && selectedRecord
        ? [
            {
              ...selectedRecord,
              careerPlan: draftPlan,
            },
          ]
        : activeRecords;
    if (targetRecords.length === 0 || isExportingWord) return;
    setIsExportingWord(true);
    try {
      await exportCareerPlanToWord(targetRecords);
    } finally {
      setIsExportingWord(false);
    }
  };

  // Analytics calculations across filtered households
  const analytics = useMemo(() => {
    const plannedRecords = activeRecords.filter((r) => {
      const cp = normalizeCareerPlan(r.careerPlan);
      return (
        cp.desiredOccupations.length > 0 ||
        cp.existingCapitals.length > 0 ||
        cp.developmentNeeds.length > 0
      );
    });

    const occByGroup = CAREER_OCCUPATION_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      count: activeRecords.filter((r) =>
        normalizeCareerPlan(r.careerPlan).desiredOccupations.some(
          (x) => x.category === g.title
        )
      ).length,
    })).sort((a, b) => b.count - a.count);

    const capByGroup = CAREER_CAPITAL_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      count: activeRecords.filter((r) =>
        normalizeCareerPlan(r.careerPlan).existingCapitals.some(
          (x) => x.category === g.title
        )
      ).length,
    })).sort((a, b) => b.count - a.count);

    const needByGroup = CAREER_DEVELOPMENT_NEED_GROUPS.map((g) => ({
      id: g.id,
      title: g.title,
      count: activeRecords.filter((r) =>
        normalizeCareerPlan(r.careerPlan).developmentNeeds.some(
          (x) => x.category === g.title
        )
      ).length,
    })).sort((a, b) => b.count - a.count);

    const topItemMap = new Map<string, number>();
    activeRecords.forEach((r) => {
      const cp = normalizeCareerPlan(r.careerPlan);
      cp.desiredOccupations.forEach((x) => {
        topItemMap.set(x.item, (topItemMap.get(x.item) || 0) + 1);
      });
    });
    const topItems = Array.from(topItemMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const topNeedItemMap = new Map<string, number>();
    activeRecords.forEach((r) => {
      const cp = normalizeCareerPlan(r.careerPlan);
      cp.developmentNeeds.forEach((x) => {
        topNeedItemMap.set(x.item, (topNeedItemMap.get(x.item) || 0) + 1);
      });
    });
    const topNeedItems = Array.from(topNeedItemMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      plannedCount: plannedRecords.length,
      occByGroup,
      capByGroup,
      needByGroup,
      topItems,
      topNeedItems,
      maxOccGroup: Math.max(...occByGroup.map((x) => x.count), 1),
      maxCapGroup: Math.max(...capByGroup.map((x) => x.count), 1),
      maxNeedGroup: Math.max(...needByGroup.map((x) => x.count), 1),
    };
  }, [activeRecords]);

  const drillFilteredRecords = useMemo(() => {
    if (analyticsDrillFilter === 'ALL') return activeRecords;
    return activeRecords.filter((r) => {
      const cp = normalizeCareerPlan(r.careerPlan);
      return (
        cp.desiredOccupations.some((x) => x.category === analyticsDrillFilter) ||
        cp.existingCapitals.some((x) => x.category === analyticsDrillFilter) ||
        cp.developmentNeeds.some((x) => x.category === analyticsDrillFilter)
      );
    });
  }, [activeRecords, analyticsDrillFilter]);

  const allCategoryTitles = useMemo(
    () => [
      ...CAREER_OCCUPATION_GROUPS.map((g) => g.title),
      ...CAREER_CAPITAL_GROUPS.map((g) => g.title),
      ...CAREER_DEVELOPMENT_NEED_GROUPS.map((g) => g.title),
    ],
    []
  );

  return (
    <div className="space-y-5 print-container">
      {/* Pastel Control Header */}
      <div className="rounded-xl border border-violet-300 bg-gradient-to-r from-[#E3D8FE] via-[#D5E4FE] to-[#CDF0E3] p-5 space-y-4 shadow-xs no-print">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold text-violet-950/85">
              วิเคราะห์ข้อมูลส่งเสริมและพัฒนาอาชีพ รายบุคคล / รายครัวเรือน · อำเภอสะเดา จังหวัดสงขลา
            </p>
            <h1 className="mt-0.5 text-xl font-bold text-slate-950">
              แผนอาชีพ / แผนพัฒนาธุรกิจ (3 ส่วน)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-violet-300 bg-white p-0.5">
              <button
                type="button"
                onClick={() => setMode('individual')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'individual'
                    ? 'bg-[#D6C5FE] text-violet-950'
                    : 'text-slate-700 hover:bg-violet-50'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                จัดทำแผนรายบุคคล
              </button>
              <button
                type="button"
                onClick={() => setMode('analytics')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'analytics'
                    ? 'bg-[#BEECE0] text-teal-950'
                    : 'text-slate-700 hover:bg-teal-50'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                วิเคราะห์ภาพรวม ({analytics.plannedCount}/{activeRecords.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => onExportExcel(activeRecords)}
              disabled={activeRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#C7EED9] px-3.5 py-2 text-xs sm:text-sm font-semibold text-emerald-950 hover:bg-[#B4E5CB] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-800" />
              ส่งออก Excel
            </button>

            <button
              type="button"
              onClick={handleExportWord}
              disabled={
                (mode === 'individual' ? !selectedRecord : activeRecords.length === 0) ||
                isExportingWord
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-[#C7E2FE] px-3.5 py-2 text-xs sm:text-sm font-semibold text-sky-950 hover:bg-[#B2D6FC] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-4 w-4 text-sky-800" />
              {isExportingWord ? 'กำลังสร้างไฟล์ Word...' : 'ส่งออก Word (.docx)'}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              disabled={activeRecords.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B2E8DA] px-3.5 py-2 text-xs sm:text-sm font-bold text-teal-950 hover:bg-[#9DDFCE] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Printer className="h-4 w-4 text-teal-900" />
              พิมพ์ PDF
            </button>
          </div>
        </div>

        {/* Search & Filter Strip */}
        <div className="flex flex-wrap items-center gap-3 border-t border-violet-300/70 pt-3">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="ค้นหาชื่อผู้ร่วมเรียนรู้ อาชีพ ทุนเดิม หรือสิ่งที่ต้องการพัฒนา..."
              className="w-full rounded-lg border border-violet-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-violet-500 focus:outline-none"
            />
          </div>

          <select
            value={unitFilter}
            onChange={(e) =>
              setUnitFilter(e.target.value as OperationalUnit | 'ทั้งหมด')
            }
            className="rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-violet-500 focus:outline-none"
          >
            <option value="ทั้งหมด">ทุกพื้นที่ใน อ.สะเดา</option>
            {OPERATIONAL_UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          {mode === 'individual' && (
            <select
              value={selectedRecordId}
              onChange={(e) => selectLearnerWithDraftFlush(e.target.value)}
              className="min-w-64 max-w-md rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-violet-500 focus:outline-none"
            >
              {activeRecords.length === 0 ? (
                <option value="">ยังไม่มีข้อมูลแบบสำรวจ</option>
              ) : (
                activeRecords.map((r) => {
                  const hasDraft = draftMap.has(r.id);
                  const cp = normalizeCareerPlan(
                    hasDraft ? draftMap.get(r.id)!.record.careerPlan : r.careerPlan
                  );
                  const count =
                    cp.desiredOccupations.length +
                    cp.existingCapitals.length +
                    cp.developmentNeeds.length;
                  return (
                    <option key={r.id} value={r.id}>
                      {hasDraft
                        ? '📝 [มีร่าง] '
                        : count === 0
                          ? '⚠ [ยังไม่มีแผน] '
                          : ''}
                      {r.fullName || '(ไม่ระบุชื่อ)'} · {r.operationalUnit} (
                      {count > 0 ? `กรอกแล้ว ${count} ข้อ` : 'ยังไม่กรอกแผนอาชีพ'})
                    </option>
                  );
                })
              )}
            </select>
          )}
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

      {activeRecords.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          ยังไม่มีข้อมูลผู้ร่วมเรียนรู้ในเงื่อนไขที่เลือก กรุณาบันทึกแบบสำรวจครัวเรือนก่อน
        </div>
      ) : mode === 'individual' && selectedRecord ? (
        <div className="space-y-5">
          {/* Individual Learner Context Card + Save Button (Screen-only) */}
          <div className="rounded-xl border border-violet-300 bg-white p-5 shadow-xs no-print">
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-violet-300 bg-gradient-to-r from-[#E7DFFE] via-[#DCEAFE] to-[#D4F3E8] p-4">
              <div>
                <div className="text-xs font-bold text-violet-950">
                  ข้อมูลพื้นฐานประกอบการวิเคราะห์แผนอาชีพ · {selectedRecord.operationalUnit}
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-slate-950">
                  <span className="inline-block rounded-lg border border-violet-300 border-l-4 border-l-violet-600 bg-gradient-to-r from-[#DECFFE] to-[#CEE4FE] px-3 py-1 font-bold text-violet-950">
                    {selectedRecord.titlePrefix === 'อื่นๆ'
                      ? selectedRecord.customTitlePrefix
                      : selectedRecord.titlePrefix}{' '}
                    {selectedRecord.fullName || '(ยังไม่ระบุชื่อ)'}
                  </span>
                </h2>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-800 tabular-nums">
                  <span>
                    อายุ:{' '}
                    <strong className="text-slate-950">
                      {selectedRecord.age !== '' ? `${selectedRecord.age} ปี` : '-'}
                    </strong>
                  </span>
                  <span>
                    เบอร์โทร:{' '}
                    <strong className="text-slate-950">
                      {selectedRecord.phone || '-'}
                    </strong>
                  </span>
                  <span>
                    อาชีพหลัก:{' '}
                    <strong className="text-slate-950">
                      {selectedRecord.hasMainOccupation
                        ? selectedRecord.mainOccupation ||
                          selectedRecord.mainOccupationCategory
                        : 'ไม่มี'}
                    </strong>
                  </span>
                  <span>
                    รายได้ผู้ร่วมเรียนรู้:{' '}
                    <strong className="text-slate-950">
                      {selectedRecord.learnerMonthlyIncome.toLocaleString()} บ./ด.
                    </strong>
                  </span>
                  <span>
                    สมาชิกครอบครัว:{' '}
                    <strong className="text-slate-950">
                      {selectedRecord.householdMemberCount} คน
                    </strong>
                  </span>
                  <span>
                    ระดับความพร้อม:{' '}
                    <strong className="text-teal-950">
                      กลุ่ม{selectedRecord.readinessLevel}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 no-print">
                <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white/80 px-2.5 py-1 text-xs font-medium text-slate-700 tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-teal-700" />
                  {formattedDraftTime
                    ? `บันทึกร่างแล้ว ${formattedDraftTime} น.`
                    : 'บันทึกร่างอัตโนมัติระหว่างกรอก'}
                </span>
                {manualDraftToast && (
                  <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-[#FBE0A3] px-2.5 py-1 text-xs font-bold text-amber-950">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    บันทึกร่างไว้ในเครื่องแล้ว
                  </span>
                )}
                {dirty && !manualDraftToast && (
                  <span className="rounded border border-amber-400 bg-[#FCE5B5] px-2.5 py-1 text-xs font-bold text-amber-950">
                    รออัปเดตเข้าระบบกลาง
                  </span>
                )}
                {saveToast && (
                  <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-[#C7EEDB] px-2.5 py-1 text-xs font-bold text-emerald-950">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {saveToast}
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleManualDraftSave}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FBE0A3] px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-950 hover:bg-[#F8D382] whitespace-nowrap cursor-pointer"
                >
                  <FileCheck2 className="h-4 w-4 text-amber-800" />
                  บันทึกร่างไว้ก่อน
                </button>
                {(currentRecordDraft || dirty) && (
                  <button
                    type="button"
                    onClick={handleDiscardDraftClick}
                    title="ลบร่างและคืนค่ากลับเป็นข้อมูลล่าสุดที่บันทึกไว้"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-[#FADDE4] px-3 py-2 text-xs font-semibold text-rose-900 hover:bg-[#F7C6D2] whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    ลบร่าง
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B2E8DA] px-4 py-2 text-xs sm:text-sm font-bold text-teal-950 hover:bg-[#9DDFCE] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Save className="h-4 w-4 text-teal-900" />
                  {isSaving ? 'กำลังบันทึก...' : 'บันทึกแผนพัฒนาอาชีพ'}
                </button>
              </div>
            </div>

            <div className="mt-4 no-print">
              <PersonSectionSwitcher
                record={selectedRecord}
                currentSection="careerplan"
                onOpenSurvey={() => {
                  flushActiveCareerDraft(true);
                  onEditRecord?.(selectedRecord, 'general');
                }}
                onOpenOnePlan={() => {
                  flushActiveCareerDraft(true);
                  onOpenOnePlan?.(selectedRecord);
                }}
                onOpenCareerPlan={() => {}}
                onOpenHousehold={() => {
                  flushActiveCareerDraft(true);
                  onOpenHousehold?.(selectedRecord);
                }}
              />
            </div>

            {restoredDraftAt && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-[#FCEBCE] px-3.5 py-2.5 text-xs text-amber-950 no-print">
                <div className="flex items-center gap-2 font-medium">
                  <FileCheck2 className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    กู้คืนข้อมูลร่างแผนพัฒนาอาชีพที่กรอกค้างไว้เรียบร้อยแล้ว (บันทึกร่างล่าสุดเมื่อ{' '}
                    {new Date(restoredDraftAt).toLocaleString('th-TH', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                    ) — สามารถแก้ไขต่อ หรือกด &ldquo;บันทึกแผนพัฒนาอาชีพ&rdquo; เพื่อยืนยันข้อมูลได้เลย
                  </span>
                </div>
              </div>
            )}

            {/* Interactive 3-Part Editor (Hidden on print; replaced cleanly by formal print sheet below) */}
            <div className="mt-4 no-print">
              <CareerPlanEditor
                key={selectedRecord.id}
                value={draftPlan}
                onChange={handlePlanChange}
              />
            </div>

            {/* Bottom Sticky Save Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-[#D0F1E6] p-4 no-print">
              <div className="text-xs font-medium text-slate-900 tabular-nums">
                สรุปแผนของ{' '}
                <strong className="text-slate-950">
                  {selectedRecord.fullName || '(ไม่ระบุชื่อ)'}
                </strong>
                : อาชีพ {draftPlan.desiredOccupations.length} ข้อ · ทุนเดิม{' '}
                {draftPlan.existingCapitals.length} ข้อ · ความต้องการพัฒนา{' '}
                {draftPlan.developmentNeeds.length} ข้อ
                <span className="ml-2 text-teal-900/80">
                  · ระบบบันทึกร่างอัตโนมัติลงเครื่องตลอดเวลา
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleManualDraftSave}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FBE0A3] px-4 py-2 text-sm font-semibold text-amber-950 hover:bg-[#F8D382] whitespace-nowrap cursor-pointer"
                >
                  <FileCheck2 className="h-4 w-4 text-amber-800" />
                  บันทึกร่างไว้ก่อน
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B2E8DA] px-5 py-2 text-sm font-bold text-teal-950 hover:bg-[#9DDFCE] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <Save className="h-4 w-4 text-teal-900" />
                  {isSaving ? 'กำลังบันทึก...' : 'บันทึกแผนพัฒนาอาชีพ'}
                </button>
              </div>
            </div>
          </div>

          {/* Print-Only Formal White-Paper Summary Report (Final Box Only, Categorized & Clean) */}
          {(() => {
            const rawPrintSummary = (
              draftPlan.businessGoalSummary.trim() ||
              generateCareerPlanSummary(draftPlan)
            ).trim();

            const blocks = rawPrintSummary
              ? rawPrintSummary
                  .split(/\n{2,}/)
                  .map((b) => b.trim())
                  .filter(Boolean)
              : [];

            let occupationSummary = '';
            let capitalSummary = '';
            const developmentCategories: Array<{ category: string; detail: string }> = [];
            const extraNotes: string[] = [];

            const cleanCategoryLabel = (label: string) =>
              label.replace(/^\d+\.\s*/, '').trim();

            blocks.forEach((block) => {
              if (block.startsWith('แนวทางอาชีพที่ต้องการพัฒนา:')) {
                occupationSummary = block
                  .slice('แนวทางอาชีพที่ต้องการพัฒนา:'.length)
                  .trim();
                return;
              }
              if (block.startsWith('ทุนและทรัพยากรที่มีอยู่เดิม:')) {
                capitalSummary = block
                  .slice('ทุนและทรัพยากรที่มีอยู่เดิม:'.length)
                  .trim();
                return;
              }
              if (block.startsWith('แผนการพัฒนาและสิ่งที่ต้องการเรียนรู้/สนับสนุน')) {
                const lines = block
                  .split(/\r?\n/)
                  .map((l) => l.trim())
                  .filter(Boolean);
                const firstLine = lines[0] || '';
                const inlineMatch = firstLine.match(
                  /^แผนการพัฒนาและสิ่งที่ต้องการเรียนรู้\/สนับสนุน\s*\(([^)]+)\)\s*:\s*(.*)$/
                );
                if (inlineMatch && lines.length === 1) {
                  developmentCategories.push({
                    category: cleanCategoryLabel(inlineMatch[1]),
                    detail: inlineMatch[2].replace(/^ได้แก่\s*/, '').trim(),
                  });
                } else {
                  lines.slice(1).forEach((line) => {
                    const cleanedLine = line.replace(/^[-•]\s*/, '').trim();
                    const colonIdx = cleanedLine.indexOf(':');
                    if (colonIdx > 0) {
                      developmentCategories.push({
                        category: cleanCategoryLabel(cleanedLine.slice(0, colonIdx)),
                        detail: cleanedLine.slice(colonIdx + 1).trim(),
                      });
                    } else if (cleanedLine) {
                      developmentCategories.push({
                        category: 'ประเด็นพัฒนาเพิ่มเติม',
                        detail: cleanedLine,
                      });
                    }
                  });
                }
                return;
              }
              extraNotes.push(block);
            });

            const hasStructuredSections =
              Boolean(occupationSummary) ||
              Boolean(capitalSummary) ||
              developmentCategories.length > 0;

            const learnerTitle = `${
              selectedRecord.titlePrefix === 'อื่นๆ'
                ? selectedRecord.customTitlePrefix
                : selectedRecord.titlePrefix
            } ${selectedRecord.fullName || '(ยังไม่ระบุชื่อ)'}`.trim();

            const printedDate = new Date().toLocaleDateString('th-TH', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
            });

            return (
              <div className="hidden print:block bg-white text-slate-950 space-y-3.5">
                {/* Formal Document Header (Pure White) */}
                <div className="border-b-2 border-slate-800 pb-2.5 bg-white">
                  <div className="flex items-baseline justify-between gap-4">
                    <div>
                      <h2 className="text-[17px] font-bold tracking-tight text-slate-950">
                        สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจรายบุคคล-รายครัวเรือน
                      </h2>
                      <p className="mt-0.5 text-[11px] text-slate-700">
                        โครงการส่งเสริมการเรียนรู้และพัฒนาอาชีพ · อำเภอสะเดา จังหวัดสงขลา
                      </p>
                    </div>
                    <p className="text-[11px] font-medium text-slate-700 whitespace-nowrap">
                      วันที่พิมพ์: {printedDate}
                    </p>
                  </div>
                </div>

                {/* Clean White Learner Metadata Table */}
                <table className="w-full border-collapse border border-slate-400 bg-white text-[11px]">
                  <tbody>
                    <tr className="border-b border-slate-300">
                      <td className="w-[38%] border-r border-slate-300 px-3 py-1.5">
                        <span className="font-bold text-slate-900">ผู้ร่วมเรียนรู้:</span>{' '}
                        <span className="font-semibold text-slate-950">{learnerTitle}</span>
                      </td>
                      <td className="w-[34%] border-r border-slate-300 px-3 py-1.5">
                        <span className="font-bold text-slate-900">พื้นที่:</span>{' '}
                        {selectedRecord.operationalUnit} อ.สะเดา จ.สงขลา
                      </td>
                      <td className="w-[28%] px-3 py-1.5 tabular-nums">
                        <span className="font-bold text-slate-900">เบอร์โทร:</span>{' '}
                        {selectedRecord.phone || '-'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border-r border-slate-300 px-3 py-1.5 tabular-nums">
                        <span className="font-bold text-slate-900">อายุ / สมาชิก:</span>{' '}
                        {selectedRecord.age !== '' ? `${selectedRecord.age} ปี` : '-'} ·{' '}
                        {selectedRecord.householdMemberCount} คน
                      </td>
                      <td className="border-r border-slate-300 px-3 py-1.5 tabular-nums">
                        <span className="font-bold text-slate-900">อาชีพหลัก / รายได้:</span>{' '}
                        {selectedRecord.hasMainOccupation
                          ? selectedRecord.mainOccupation ||
                            selectedRecord.mainOccupationCategory
                          : 'ไม่มี'}{' '}
                        ({selectedRecord.learnerMonthlyIncome.toLocaleString()} บ./ด.)
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="font-bold text-slate-900">ความพร้อม:</span> กลุ่ม
                        {selectedRecord.readinessLevel}
                        {selectedRecord.mentorName
                          ? ` · พี่เลี้ยง: ${selectedRecord.mentorName}`
                          : ''}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {/* Categorized Summary Body */}
                {!rawPrintSummary ? (
                  <div className="border border-slate-400 bg-white p-5 text-center text-xs text-slate-600">
                    ยังไม่มีข้อความสรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจ
                  </div>
                ) : hasStructuredSections ? (
                  <div className="space-y-3 bg-white">
                    {/* Row 1: Balanced 2-Column Overview (Goal & Capital) */}
                    {(occupationSummary || capitalSummary) && (
                      <div
                        className={`grid gap-3 ${
                          occupationSummary && capitalSummary
                            ? 'grid-cols-2'
                            : 'grid-cols-1'
                        }`}
                      >
                        {occupationSummary && (
                          <div className="border border-slate-400 bg-white p-3 print-avoid-break">
                            <h3 className="border-b border-slate-300 pb-1 text-[12px] font-bold text-slate-950">
                              แนวทางอาชีพที่ต้องการพัฒนาและสร้างรายได้
                            </h3>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-900 whitespace-pre-line">
                              {occupationSummary}
                            </p>
                          </div>
                        )}

                        {capitalSummary && (
                          <div className="border border-slate-400 bg-white p-3 print-avoid-break">
                            <h3 className="border-b border-slate-300 pb-1 text-[12px] font-bold text-slate-950">
                              ทุนและทรัพยากรที่มีอยู่เดิม
                            </h3>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-900 whitespace-pre-line">
                              {capitalSummary}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Row 2: Categorized Development Needs & Learning Plan */}
                    {developmentCategories.length > 0 && (
                      <div className="border border-slate-400 bg-white p-3">
                        <h3 className="border-b border-slate-300 pb-1.5 text-[12px] font-bold text-slate-950">
                          แผนการพัฒนาและสิ่งที่ต้องการเรียนรู้ / รับการสนับสนุนเพิ่มเติม
                        </h3>
                        <div className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-2.5">
                          {developmentCategories.map((entry, idx) => (
                            <div
                              key={`${entry.category}-${idx}`}
                              className="border-b border-slate-200 pb-2 print-avoid-break"
                            >
                              <p className="text-[11px] font-bold text-slate-950">
                                {entry.category}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-800">
                                {entry.detail}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Row 3: Custom Added Details / Extra Notes */}
                    {extraNotes.length > 0 && (
                      <div className="border border-slate-400 bg-white p-3 print-avoid-break">
                        <h3 className="border-b border-slate-300 pb-1 text-[12px] font-bold text-slate-950">
                          รายละเอียดเพิ่มเติมและแนวทางดำเนินงาน
                        </h3>
                        <div className="mt-1.5 space-y-1.5 text-[11px] leading-relaxed text-slate-900 whitespace-pre-line">
                          {extraNotes.map((note, idx) => (
                            <p key={idx}>{note}</p>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="border border-slate-400 bg-white p-4 print-avoid-break">
                    <h3 className="border-b border-slate-300 pb-1.5 text-[12px] font-bold text-slate-950">
                      สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจรายบุคคล-รายครัวเรือน
                    </h3>
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-900 whitespace-pre-line">
                      {rawPrintSummary}
                    </p>
                  </div>
                )}

                {/* Formal White Signature Footer */}
                <div className="grid grid-cols-2 gap-8 pt-4 text-[11px] text-slate-800 print-avoid-break">
                  <div className="text-center">
                    <p>ลงชื่อ ...............................................................</p>
                    <p className="mt-1">({learnerTitle})</p>
                    <p className="text-[10px] text-slate-600">ผู้ร่วมเรียนรู้</p>
                  </div>
                  <div className="text-center">
                    <p>ลงชื่อ ...............................................................</p>
                    <p className="mt-1">
                      ({selectedRecord.mentorName || '...................................................'})
                    </p>
                    <p className="text-[10px] text-slate-600">พี่เลี้ยง / เจ้าหน้าที่ผู้จัดทำแผน</p>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        /* Mode B: Analytics & Household Matrix */
        <div className="space-y-5">
          {/* Top Pastel KPI Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-teal-300 bg-[#C8EFE3] p-4 shadow-xs">
              <p className="text-xs font-bold text-teal-950">
                ครัวเรือนที่จัดทำแผนอาชีพแล้ว
              </p>
              <p className="mt-1 font-mono text-2xl font-bold text-teal-950 tabular-nums">
                {analytics.plannedCount}{' '}
                <span className="font-sans text-sm font-semibold text-teal-900">
                  / {activeRecords.length} ราย
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-sky-300 bg-[#CEE5FD] p-4 shadow-xs">
              <p className="text-xs font-bold text-sky-950">
                กลุ่มอาชีพที่ต้องการมากที่สุด
              </p>
              <p className="mt-1 truncate text-sm font-bold text-sky-950">
                {analytics.occByGroup[0]?.count > 0
                  ? analytics.occByGroup[0].title
                  : '- ยังไม่มีข้อมูล -'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-sky-900 tabular-nums">
                {analytics.occByGroup[0]?.count || 0} ครัวเรือน
              </p>
            </div>
            <div className="rounded-xl border border-amber-300 bg-[#FCE5B8] p-4 shadow-xs">
              <p className="text-xs font-bold text-amber-950">
                ทุน/ทรัพยากรเดิมที่พบมากที่สุด
              </p>
              <p className="mt-1 truncate text-sm font-bold text-amber-950">
                {analytics.capByGroup[0]?.count > 0
                  ? analytics.capByGroup[0].title
                  : '- ยังไม่มีข้อมูล -'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-amber-900 tabular-nums">
                {analytics.capByGroup[0]?.count || 0} ครัวเรือน
              </p>
            </div>
            <div className="rounded-xl border border-violet-300 bg-[#E0D8FD] p-4 shadow-xs">
              <p className="text-xs font-bold text-violet-950">
                ความต้องการพัฒนาอาชีพอันดับ 1
              </p>
              <p className="mt-1 truncate text-sm font-bold text-violet-950">
                {analytics.needByGroup[0]?.count > 0
                  ? analytics.needByGroup[0].title
                  : '- ยังไม่มีข้อมูล -'}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-violet-900 tabular-nums">
                {analytics.needByGroup[0]?.count || 0} ครัวเรือน
              </p>
            </div>
          </div>

          {/* 3-Column Pastel Group Analysis */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Part 1 Analytics (Pastel Mint) */}
            <section className="rounded-xl border border-teal-300 bg-[#CBEFE3] p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-teal-300/80 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-teal-950">
                  <Briefcase className="h-4 w-4 text-teal-800" />
                  ส่วนที่ 1: กลุ่มอาชีพที่ต้องการ (9 กลุ่ม)
                </h2>
              </div>
              <div className="mt-3 space-y-2">
                {analytics.occByGroup.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setAnalyticsDrillFilter((prev) =>
                        prev === g.title ? 'ALL' : g.title
                      )
                    }
                    className={`w-full text-left rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                      analyticsDrillFilter === g.title
                        ? 'border-teal-600 bg-[#B6E7D8]'
                        : 'border-teal-200 bg-white/95 hover:border-teal-400 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-slate-900">
                        {g.title}
                      </span>
                      <span className="ml-2 shrink-0 font-mono font-bold text-teal-950 tabular-nums">
                        {g.count}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-teal-100">
                      <div
                        className="h-full bg-[#2EC4B6]"
                        style={{
                          width: `${g.count === 0 ? 0 : Math.max(6, Math.round((g.count / analytics.maxOccGroup) * 100))}%`,
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Part 2 Analytics (Pastel Sage/Pistachio) */}
            <section className="rounded-xl border border-emerald-300 bg-[#D1F2D3] p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-emerald-300/80 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                  <Layers className="h-4 w-4 text-emerald-800" />
                  ส่วนที่ 2: ทุนและทรัพยากรเดิม (6 ด้าน)
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {analytics.capByGroup.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setAnalyticsDrillFilter((prev) =>
                        prev === g.title ? 'ALL' : g.title
                      )
                    }
                    className={`w-full text-left rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                      analyticsDrillFilter === g.title
                        ? 'border-emerald-600 bg-[#B8E7BE]'
                        : 'border-emerald-200 bg-white/95 hover:border-emerald-400 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-slate-900">
                        {g.title}
                      </span>
                      <span className="ml-2 shrink-0 font-mono font-bold text-emerald-950 tabular-nums">
                        {g.count}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full bg-[#34D399]"
                        style={{
                          width: `${g.count === 0 ? 0 : Math.max(6, Math.round((g.count / analytics.maxCapGroup) * 100))}%`,
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>

              {analytics.topItems.length > 0 && (
                <div className="mt-4 border-t border-emerald-300/80 pt-3">
                  <p className="text-xs font-bold text-emerald-950">
                    อาชีพย่อยที่ได้รับความสนใจสูงสุด
                  </p>
                  <div className="mt-1.5 space-y-1 text-xs font-medium text-slate-800">
                    {analytics.topItems.map(([label, cnt]) => (
                      <div key={label} className="flex justify-between gap-2">
                        <span className="truncate">• {label}</span>
                        <span className="font-mono font-bold text-emerald-950 tabular-nums shrink-0">
                          {cnt} ราย
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Part 3 Analytics (Pastel Lavender-Sky) */}
            <section className="rounded-xl border border-sky-300 bg-[#CEE5FD] p-5 shadow-xs">
              <div className="flex items-center justify-between border-b border-sky-300/80 pb-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-sky-950">
                  <Sparkles className="h-4 w-4 text-sky-700" />
                  ส่วนที่ 3: สิ่งที่ต้องการพัฒนา (6 ด้าน)
                </h2>
              </div>
              <div className="mt-3 space-y-2.5">
                {analytics.needByGroup.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      setAnalyticsDrillFilter((prev) =>
                        prev === g.title ? 'ALL' : g.title
                      )
                    }
                    className={`w-full text-left rounded-lg border px-2.5 py-1.5 transition-colors cursor-pointer ${
                      analyticsDrillFilter === g.title
                        ? 'border-sky-600 bg-[#B6D7FB]'
                        : 'border-sky-200 bg-white/95 hover:border-sky-400 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-slate-900">
                        {g.title}
                      </span>
                      <span className="ml-2 shrink-0 font-mono font-bold text-sky-950 tabular-nums">
                        {g.count}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                      <div
                        className="h-full bg-[#60A5FA]"
                        style={{
                          width: `${g.count === 0 ? 0 : Math.max(6, Math.round((g.count / analytics.maxNeedGroup) * 100))}%`,
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>

              {analytics.topNeedItems.length > 0 && (
                <div className="mt-4 border-t border-sky-300/80 pt-3">
                  <p className="text-xs font-bold text-sky-950">
                    ประเด็นสนับสนุนที่ต้องการมากที่สุด
                  </p>
                  <div className="mt-1.5 space-y-1 text-xs font-medium text-slate-800">
                    {analytics.topNeedItems.map(([label, cnt]) => (
                      <div key={label} className="flex justify-between gap-2">
                        <span className="truncate">• {label}</span>
                        <span className="font-mono font-bold text-sky-950 tabular-nums shrink-0">
                          {cnt} ราย
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Drill-down Table */}
          <div className="overflow-hidden rounded-xl border border-violet-300 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-violet-300 bg-[#E4D8FE] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-violet-950">
                  ตารางสรุปแผนอาชีพ / แผนพัฒนาธุรกิจรายบุคคลและครัวเรือน ({drillFilteredRecords.length} รายการ)
                </h3>
                <p className="text-xs font-medium text-violet-950/85">
                  คลิกหมวดหมู่ด้านบนหรือเลือกตัวกรองเพื่อดูเฉพาะกลุ่มเป้าหมายที่ตรงกัน (แถวสีครีมทอง = ยังไม่ได้จัดทำแผนอาชีพ)
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <select
                  value={analyticsDrillFilter}
                  onChange={(e) => setAnalyticsDrillFilter(e.target.value)}
                  className="max-w-72 rounded-lg border border-violet-300 bg-white px-3 py-1.5 text-xs text-slate-800 focus:border-violet-600 focus:outline-none"
                >
                  <option value="ALL">แสดงทุกหมวดหมู่</option>
                  {allCategoryTitles.map((title) => (
                    <option key={title} value={title}>
                      {title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-violet-300 bg-[#EDE5FE] text-violet-950">
                  <tr>
                    <th className="w-[18%] px-4 py-3 font-bold">ผู้ร่วมเรียนรู้ / พื้นที่</th>
                    <th className="w-[26%] px-3 py-3 font-bold">
                      1. อาชีพสำหรับการพัฒนาและสร้างรายได้
                    </th>
                    <th className="w-[24%] px-3 py-3 font-bold">
                      2. ทุนหรือทรัพยากรที่มีอยู่เดิม
                    </th>
                    <th className="w-[24%] px-3 py-3 font-bold">
                      3. ความต้องการพัฒนาอาชีพ
                    </th>
                    <th className="w-[8%] px-3 py-3 text-right font-bold no-print">
                      จัดการ
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 align-top">
                  {drillFilteredRecords.map((rec) => {
                    const cp = normalizeCareerPlan(rec.careerPlan);
                    const hasAnyCareerPlan =
                      cp.desiredOccupations.length > 0 ||
                      cp.existingCapitals.length > 0 ||
                      cp.developmentNeeds.length > 0;
                    const prefix =
                      rec.titlePrefix === 'อื่นๆ'
                        ? rec.customTitlePrefix
                        : rec.titlePrefix;
                    return (
                      <tr
                        key={rec.id}
                        className={
                          hasAnyCareerPlan
                            ? 'hover:bg-[#EEF5FE]'
                            : 'bg-[#FDEFD5] hover:bg-[#FCE2B6]'
                        }
                      >
                        <td className="px-4 py-3">
                          <div className="inline-block rounded-md border border-teal-300 border-l-4 border-l-teal-600 bg-gradient-to-r from-[#C9EFE5] to-[#CFE8FE] px-2.5 py-0.5 font-bold text-teal-950">
                            {prefix} {rec.fullName || '(ยังไม่ระบุชื่อ)'}
                          </div>
                          <div className="mt-0.5 text-slate-600">
                            {rec.operationalUnit} · {rec.phone || 'ไม่มีเบอร์'}
                          </div>
                          <div className="mt-1 text-[11px] text-slate-700 tabular-nums">
                            รายได้ปัจจุบัน: {rec.learnerMonthlyIncome.toLocaleString()} บ./ด.
                          </div>
                          {!hasAnyCareerPlan && (
                            <span className="mt-1 inline-block rounded border border-amber-400 bg-[#FCE1A6] px-1.5 py-0.5 text-[11px] font-bold text-amber-950">
                              ยังไม่มีแผนอาชีพ
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {cp.desiredOccupations.length === 0 ? (
                            <span className="text-amber-800/80 font-medium">- ยังไม่ระบุ -</span>
                          ) : (
                            <ul className="space-y-1 text-slate-700">
                              {cp.desiredOccupations.map((x) => (
                                <li key={x.id}>
                                  • <strong className="text-slate-900">{x.item}</strong>
                                  {x.detail ? (
                                    <span className="text-slate-600"> ({x.detail})</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {cp.existingCapitals.length === 0 ? (
                            <span className="text-amber-800/80 font-medium">- ยังไม่ระบุ -</span>
                          ) : (
                            <ul className="space-y-1 text-slate-700">
                              {cp.existingCapitals.map((x) => (
                                <li key={x.id}>
                                  • <strong className="text-slate-900">{x.item}</strong>
                                  {x.detail ? (
                                    <span className="text-slate-600"> ({x.detail})</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {cp.developmentNeeds.length === 0 ? (
                            <span className="text-amber-800/80 font-medium">- ยังไม่ระบุ -</span>
                          ) : (
                            <ul className="space-y-1 text-slate-700">
                              {cp.developmentNeeds.map((x) => (
                                <li key={x.id}>
                                  • <strong className="text-slate-900">{x.item}</strong>
                                  {x.detail ? (
                                    <span className="text-slate-600"> ({x.detail})</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          )}
                          {cp.businessGoalSummary && (
                            <p className="mt-1.5 border-t border-slate-100 pt-1 text-[11px] text-teal-800 whitespace-pre-line">
                              เป้าหมาย: {cp.businessGoalSummary}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right no-print">
                          <button
                            type="button"
                            onClick={() => {
                              selectLearnerWithDraftFlush(rec.id);
                              setMode('individual');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-[#F2ECFF] px-2.5 py-1.5 text-xs font-semibold text-violet-950 hover:bg-[#E4D9FF] whitespace-nowrap cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            จัดทำแผน
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

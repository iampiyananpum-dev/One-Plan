import React, { useEffect, useMemo, useState } from 'react';
import { Link2, Search, Unlink, Users, X } from 'lucide-react';
import { SurveyRecord } from '../types/survey';
import {
  HOUSEHOLD_LINK_RELATIONS,
  formatLearnerFullName,
  getExistingThirdPartyPartner,
  getPairedPartner,
} from '../utils/householdGrouping';

interface HouseholdLinkModalProps {
  open: boolean;
  records: SurveyRecord[];
  initialLearnerId?: string;
  onClose: () => void;
  onSaveLink: (
    primaryLearnerId: string,
    hasLink: boolean,
    partnerLearnerId: string,
    relationLabel: string
  ) => Promise<void>;
}

export const HouseholdLinkModal: React.FC<HouseholdLinkModalProps> = ({
  open,
  records,
  initialLearnerId,
  onClose,
  onSaveLink,
}) => {
  const activeRecords = useMemo(
    () =>
      records
        .filter((r) => !r.deleted)
        .sort((a, b) =>
          (a.fullName || '').localeCompare(b.fullName || '', 'th')
        ),
    [records]
  );

  const [primaryId, setPrimaryId] = useState<string>('');
  const [hasLink, setHasLink] = useState<boolean>(false);
  const [partnerId, setPartnerId] = useState<string>('');
  const [relationLabel, setRelationLabel] = useState<string>('');
  const [searchPartner, setSearchPartner] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const chosenId =
      initialLearnerId && activeRecords.some((r) => r.id === initialLearnerId)
        ? initialLearnerId
        : activeRecords[0]?.id || '';
    setPrimaryId(chosenId);
    setSearchPartner('');
  }, [open, initialLearnerId, activeRecords]);

  const primaryRecord = useMemo(
    () => activeRecords.find((r) => r.id === primaryId) || null,
    [activeRecords, primaryId]
  );

  useEffect(() => {
    if (!primaryRecord) return;
    const currentPartner = getPairedPartner(primaryRecord, activeRecords);
    const linked = Boolean(currentPartner);
    setHasLink(linked);
    setPartnerId(currentPartner?.id || '');
    setRelationLabel(
      primaryRecord.householdLinkRelation ||
        currentPartner?.householdLinkRelation ||
        ''
    );
  }, [primaryRecord?.id]);

  const partnerCandidates = useMemo(() => {
    const q = searchPartner.trim().toLowerCase();
    return activeRecords
      .filter((r) => r.id !== primaryId)
      .filter((r) => {
        if (!q) return true;
        const text = [
          r.fullName,
          r.phone,
          r.operationalUnit,
          r.address.houseNo,
          r.address.moo,
          r.address.subDistrict,
        ]
          .join(' ')
          .toLowerCase();
        return text.includes(q);
      });
  }, [activeRecords, primaryId, searchPartner]);

  if (!open) return null;

  const canSave =
    Boolean(primaryRecord) && (!hasLink || (hasLink && Boolean(partnerId)));

  const handleConfirm = async () => {
    if (!primaryRecord || !canSave || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveLink(
        primaryRecord.id,
        hasLink,
        hasLink ? partnerId : '',
        hasLink ? relationLabel : ''
      );
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-[#0D5C63]">
              <Link2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                การเชื่อมโยงครัวเรือน (สูงสุด 2 คน / ครัวเรือน)
              </h2>
              <p className="text-xs text-slate-500">
                จับคู่ผู้ร่วมเรียนรู้ 2 คนที่อาศัยอยู่ในครัวเรือนเดียวกันเพื่อรายงานผลระดับครัวเรือน
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {activeRecords.length < 2 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              ต้องมีข้อมูลผู้ร่วมเรียนรู้ในระบบอย่างน้อย 2 คน จึงจะสามารถจับคู่เชื่อมโยงครัวเรือนได้ค่ะ
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  1. เลือกผู้ร่วมเรียนรู้หลัก
                </label>
                <select
                  value={primaryId}
                  onChange={(e) => setPrimaryId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-[#0D5C63] focus:outline-none"
                >
                  {activeRecords.map((r) => {
                    const p = getPairedPartner(r, activeRecords);
                    return (
                      <option key={r.id} value={r.id}>
                        {formatLearnerFullName(r)} · {r.operationalUnit}
                        {p ? ` (เชื่อมโยงกับ ${formatLearnerFullName(p)})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  2. ผู้ร่วมเรียนรู้รายนี้มีการเชื่อมโยงครัวเรือนหรือไม่?
                </label>
                <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${
                      !hasLink
                        ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="modalHasLink"
                      checked={!hasLink}
                      onChange={() => {
                        setHasLink(false);
                        setPartnerId('');
                        setRelationLabel('');
                      }}
                      className="accent-[#0D5C63]"
                    />
                    <Unlink className="h-4 w-4 shrink-0" />
                    <span>ไม่มีการเชื่อมโยงครัวเรือน</span>
                  </label>

                  <label
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${
                      hasLink
                        ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="modalHasLink"
                      checked={hasLink}
                      onChange={() => setHasLink(true)}
                      className="accent-[#0D5C63]"
                    />
                    <Users className="h-4 w-4 shrink-0" />
                    <span>มี — เชื่อมโยงกับผู้ร่วมเรียนรู้อื่น</span>
                  </label>
                </div>
              </div>

              {hasLink && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800">
                      3. กดเลือกรายชื่อผู้ร่วมเรียนรู้ในระบบเพื่อจับคู่ (เลือกได้ 1 คน)
                    </label>
                    <select
                      value={relationLabel}
                      onChange={(e) => setRelationLabel(e.target.value)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-[#0D5C63] focus:outline-none"
                    >
                      <option value="">ระบุความสัมพันธ์ (ไม่บังคับ)</option>
                      {HOUSEHOLD_LINK_RELATIONS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchPartner}
                      onChange={(e) => setSearchPartner(e.target.value)}
                      placeholder="ค้นหาชื่อผู้ร่วมเรียนรู้ พื้นที่ หรือบ้านเลขที่..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
                    />
                  </div>

                  <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                    {partnerCandidates.length === 0 ? (
                      <p className="py-4 text-center text-xs text-slate-500">
                        ไม่พบรายชื่อผู้ร่วมเรียนรู้ที่ตรงกับคำค้นหา
                      </p>
                    ) : (
                      partnerCandidates.map((cand) => {
                        const existingOther = getExistingThirdPartyPartner(
                          cand,
                          primaryId,
                          activeRecords
                        );
                        const isBlocked = Boolean(existingOther);
                        const isSelected = partnerId === cand.id;
                        const addr = [
                          cand.address.houseNo,
                          cand.address.moo ? `ม.${cand.address.moo}` : '',
                          cand.operationalUnit,
                        ]
                          .filter(Boolean)
                          .join(' ');

                        return (
                          <button
                            key={cand.id}
                            type="button"
                            disabled={isBlocked}
                            onClick={() => setPartnerId(cand.id)}
                            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                              isSelected
                                ? 'border-[#0D5C63] bg-teal-50'
                                : isBlocked
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-65'
                                  : 'cursor-pointer border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs sm:text-sm font-bold text-slate-900">
                                {formatLearnerFullName(cand)}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                {addr} · โทร {cand.phone || '-'} · อายุ{' '}
                                {cand.age !== '' ? `${cand.age} ปี` : '-'}
                              </p>
                              {existingOther && (
                                <p className="mt-0.5 text-[11px] font-medium text-amber-700">
                                  เชื่อมโยงกับ {formatLearnerFullName(existingOther)}{' '}
                                  แล้ว (ครบ 2 คน/ครัวเรือน)
                                </p>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-semibold ${
                                isSelected
                                  ? 'bg-[#0D5C63] text-white'
                                  : isBlocked
                                    ? 'text-slate-400'
                                    : 'border border-slate-300 text-slate-700'
                              }`}
                            >
                              {isSelected
                                ? 'เลือกจับคู่แล้ว ✓'
                                : isBlocked
                                  ? 'ไม่ว่าง'
                                  : 'กดเลือก'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={!canSave || isSaving}
            onClick={handleConfirm}
            className="rounded-lg bg-[#0D5C63] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#094349] disabled:opacity-50 cursor-pointer"
          >
            {isSaving ? 'กำลังบันทึก...' : 'บันทึกการเชื่อมโยงครัวเรือน'}
          </button>
        </div>
      </div>
    </div>
  );
};

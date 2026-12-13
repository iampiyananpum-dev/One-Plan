import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileCheck2,
  Link2,
  MapPin,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import {
  byPostalCode as findThaiSubdistrictsByPostalCode,
  districts as getThaiDistricts,
  match as matchThaiAddress,
  provinces as getThaiProvinces,
  subdistricts as getThaiSubdistricts,
} from '@geothai/core';
import {
  AID_TYPES_2569,
  CAREER_NEED_OPTIONS,
  ChildAgeGroup,
  ChildEducationStatus,
  ChildSituation,
  DEPENDENT_BURDEN_OPTIONS,
  DISABILITY_TYPE_OPTIONS,
  EDUCATION_LEVELS,
  HOUSING_TYPE_OPTIONS,
  LEARNER_CHARACTERISTIC_OPTIONS,
  OCCUPATION_CATEGORIES,
  ONE_PLAN_ASPECT_META,
  OPERATIONAL_UNITS,
  OccupationCategory,
  OnePlanAspectKey,
  OperationalUnit,
  READINESS_LEVELS,
  ReadinessLevel,
  SurveyRecord,
  TARGET_GROUP_LABELS,
  THAI_MONTHS,
  THAI_WELFARE_AGENCIES,
  TargetGroup,
  VULNERABILITY_OPTIONS,
  generateCareerPlanSummary,
  normalizeCareerPlan,
} from '../types/survey';
import {
  calculateAgeFromBirthDate,
  detectRecordAnomalies,
  parseBirthDatePartsBE,
} from '../utils/anomalies';
import {
  HOUSEHOLD_LINK_RELATIONS,
  formatLearnerFullName,
  getExistingThirdPartyPartner,
} from '../utils/householdGrouping';
import { CareerPlanEditor } from './CareerPlanEditor';

const CUSTOM_PARTNER_STORAGE_KEY = 'oneplan_custom_partner_agencies';

function stripThaiAdminPrefix(name: string): string {
  return name
    .trim()
    .replace(/^(จังหวัด|จ\.|อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง)\s*/g, '')
    .trim();
}

interface SurveyFormProps {
  initialRecord: SurveyRecord;
  allRecords: SurveyRecord[];
  isEditing: boolean;
  restoredFromDraftAt?: string | null;
  onAutoSaveDraft: (record: SurveyRecord) => string;
  onManualSaveDraft: (record: SurveyRecord) => string;
  onPauseAndBack: (record: SurveyRecord, hasChanges: boolean) => void;
  onDiscardDraft: (recordId: string, hasChanges: boolean) => void;
  onSave: (record: SurveyRecord) => void;
}

function getAgeGroupFromAge(age: number | ''): ChildAgeGroup {
  const n = Number(age);
  if (age === '' || Number.isNaN(n) || n <= 5) return '0-5 ปี';
  if (n <= 12) return '6-12 ปี';
  if (n <= 18) return '13-18 ปี';
  return '18 ปีขึ้นไป';
}

export const SurveyForm: React.FC<SurveyFormProps> = ({
  initialRecord,
  allRecords,
  isEditing,
  restoredFromDraftAt,
  onAutoSaveDraft,
  onManualSaveDraft,
  onPauseAndBack,
  onDiscardDraft,
  onSave,
}) => {
  const [form, setForm] = useState<SurveyRecord>(() => {
    const initialComputedAge =
      !initialRecord.birthDateUnknown &&
      initialRecord.birthDate &&
      initialRecord.age === ''
        ? calculateAgeFromBirthDate(initialRecord.birthDate)
        : initialRecord.age;
    return {
      ...initialRecord,
      age: initialComputedAge,
      hasDependents: initialRecord.hasDependents ?? false,
      dependentTypes: [...(initialRecord.dependentTypes || [])],
      housingType: initialRecord.housingType || 'บ้านของตนเอง/เจ้าของบ้าน',
      housingTypeOther: initialRecord.housingTypeOther || '',
      learnerCharacteristic: initialRecord.learnerCharacteristic || 'แรงงานนอกระบบ',
      learnerDisabilityType: initialRecord.learnerDisabilityType || '',
      learnerDisabilityOther: initialRecord.learnerDisabilityOther || '',
      learnerCharacteristicDetail: initialRecord.learnerCharacteristicDetail || '',
      address: { ...initialRecord.address },
      emergencyContact: { ...initialRecord.emergencyContact },
      children: initialRecord.children.map((c) => ({ ...c })),
      aidTypes: [...initialRecord.aidTypes],
      vulnerabilities: [...initialRecord.vulnerabilities],
      careerDevelopmentNeeds: [...initialRecord.careerDevelopmentNeeds],
      onePlan: {
        finance: {
          ...initialRecord.onePlan.finance,
          partners: [...(initialRecord.onePlan.finance.partners || [])],
        },
        health: {
          ...initialRecord.onePlan.health,
          partners: [...(initialRecord.onePlan.health.partners || [])],
        },
        education: {
          ...initialRecord.onePlan.education,
          partners: [...(initialRecord.onePlan.education.partners || [])],
        },
        housing: {
          ...initialRecord.onePlan.housing,
          partners: [...(initialRecord.onePlan.housing.partners || [])],
        },
        welfare: {
          ...initialRecord.onePlan.welfare,
          partners: [...(initialRecord.onePlan.welfare.partners || [])],
        },
        occupationIncome: {
          ...initialRecord.onePlan.occupationIncome,
          partners: [...(initialRecord.onePlan.occupationIncome.partners || [])],
        },
        communitySocial: {
          ...initialRecord.onePlan.communitySocial,
          partners: [...(initialRecord.onePlan.communitySocial.partners || [])],
        },
      },
      careerPlan: (() => {
        const cp = normalizeCareerPlan(initialRecord.careerPlan);
        if (cp.businessGoalSummary.trim() === '') {
          const auto = generateCareerPlanSummary(cp);
          if (auto) cp.businessGoalSummary = auto;
        }
        return cp;
      })(),
      hasHouseholdLink: Boolean(
        initialRecord.hasHouseholdLink && initialRecord.linkedLearnerId
      ),
      linkedLearnerId: initialRecord.linkedLearnerId || '',
      householdLinkRelation: initialRecord.householdLinkRelation || '',
    };
  });

  const [partnerSearchQuery, setPartnerSearchQuery] = useState('');
  const [vulnLimitNotice, setVulnLimitNotice] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    restoredFromDraftAt || null
  );
  const [manualDraftToast, setManualDraftToast] = useState(false);

  const isFirstRenderRef = useRef(true);
  const hasChangesRef = useRef(Boolean(restoredFromDraftAt));
  const didSubmitOrDiscardRef = useRef(false);
  const formRef = useRef(form);
  formRef.current = form;

  const autoSaveFnRef = useRef(onAutoSaveDraft);
  autoSaveFnRef.current = onAutoSaveDraft;

  // บันทึกร่างอัตโนมัติหลังหยุดพิมพ์ 400ms
  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    hasChangesRef.current = true;
    const timer = window.setTimeout(() => {
      if (!didSubmitOrDiscardRef.current) {
        const savedAt = autoSaveFnRef.current(formRef.current);
        setDraftSavedAt(savedAt);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [form]);

  // บันทึกร่างทันทีเมื่อปิดแท็บ รีเฟรช หรือสลับออกจากหน้าแบบสำรวจ
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (hasChangesRef.current && !didSubmitOrDiscardRef.current) {
        autoSaveFnRef.current(formRef.current);
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (hasChangesRef.current && !didSubmitOrDiscardRef.current) {
        autoSaveFnRef.current(formRef.current);
      }
    };
  }, []);

  // วัน/เดือน/ปีเกิด (พ.ศ.) และคำนวณอายุอัตโนมัติ
  const currentYearBE = new Date().getFullYear() + 543;
  const [birthParts, setBirthParts] = useState<{
    day: number | '';
    month: number | '';
    yearBE: number | '';
  }>(() => parseBirthDatePartsBE(initialRecord.birthDate));

  // ข้อมูลที่อยู่ไทยแบบลำดับขั้น (จังหวัด -> อำเภอ -> ตำบล -> รหัสไปรษณีย์อัตโนมัติ)
  const sortedProvinces = useMemo(() => {
    const all = getThaiProvinces();
    return [...all].sort((a, b) => {
      if (a.name_th === 'สงขลา') return -1;
      if (b.name_th === 'สงขลา') return 1;
      return a.name_th.localeCompare(b.name_th, 'th');
    });
  }, []);

  const [geoCodes, setGeoCodes] = useState<{
    provinceCode: string;
    districtCode: string;
    subdistrictCode: string;
  }>(() => {
    const provClean = stripThaiAdminPrefix(initialRecord.address.province || '');
    const distClean = stripThaiAdminPrefix(initialRecord.address.district || '');
    const subClean = stripThaiAdminPrefix(initialRecord.address.subDistrict || '');

    const prov = getThaiProvinces().find((p) => p.name_th === provClean);
    if (prov) {
      const dist = distClean
        ? getThaiDistricts(prov.code).find((d) => d.name_th === distClean)
        : undefined;
      const sub =
        dist && subClean
          ? getThaiSubdistricts(dist.code).find((s) => s.name_th === subClean)
          : undefined;
      return {
        provinceCode: prov.code,
        districtCode: dist?.code || '',
        subdistrictCode: sub?.code || '',
      };
    }

    if (subClean) {
      const matched = matchThaiAddress({
        subdistrict: subClean,
        ...(provClean ? { province: provClean } : {}),
        ...(distClean ? { district: distClean } : {}),
      });
      if (matched.length === 1) {
        return {
          provinceCode: matched[0].province.code,
          districtCode: matched[0].district.code,
          subdistrictCode: matched[0].subdistrict.code,
        };
      }
    }
    return { provinceCode: '', districtCode: '', subdistrictCode: '' };
  });

  const districtOptions = useMemo(
    () => (geoCodes.provinceCode ? getThaiDistricts(geoCodes.provinceCode) : []),
    [geoCodes.provinceCode]
  );

  const subdistrictOptions = useMemo(
    () => (geoCodes.districtCode ? getThaiSubdistricts(geoCodes.districtCode) : []),
    [geoCodes.districtCode]
  );

  const selectedSubdistrictObj = useMemo(
    () => subdistrictOptions.find((s) => s.code === geoCodes.subdistrictCode),
    [subdistrictOptions, geoCodes.subdistrictCode]
  );

  // ภาคีหน่วยงาน (ตัวเลือกมาตรฐานด้านสงเคราะห์ของไทย + กรอกเพิ่มเอง)
  const [customPartners, setCustomPartners] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PARTNER_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [customPartnerInput, setCustomPartnerInput] = useState('');
  const [openAspectPartnerKey, setOpenAspectPartnerKey] =
    useState<OnePlanAspectKey | null>(null);
  const [aspectCustomPartnerInput, setAspectCustomPartnerInput] = useState('');

  const selectedPartners = useMemo(
    () =>
      form.partnerAgency
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    [form.partnerAgency]
  );

  const allPartnerOptions = useMemo(() => {
    const aspectPartners = ONE_PLAN_ASPECT_META.flatMap(
      (m) => form.onePlan[m.key].partners || []
    );
    const merged = [
      ...THAI_WELFARE_AGENCIES,
      ...customPartners,
      ...selectedPartners,
      ...aspectPartners,
    ];
    const seen = new Set<string>();
    return merged.filter((item) => {
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) return false;
      seen.add(trimmed);
      return true;
    });
  }, [customPartners, selectedPartners, form.onePlan]);

  const registerCustomPartner = (rawName: string): string => {
    const name = rawName.trim().replace(/,/g, ' ');
    if (!name) return '';
    if (!THAI_WELFARE_AGENCIES.includes(name) && !customPartners.includes(name)) {
      const updatedCustom = [...customPartners, name];
      setCustomPartners(updatedCustom);
      try {
        localStorage.setItem(
          CUSTOM_PARTNER_STORAGE_KEY,
          JSON.stringify(updatedCustom)
        );
      } catch {
        // ignore storage quota errors
      }
    }
    return name;
  };

  const togglePartnerAgency = (agency: string) => {
    const next = selectedPartners.includes(agency)
      ? selectedPartners.filter((item) => item !== agency)
      : [...selectedPartners, agency];
    setForm((p) => ({ ...p, partnerAgency: next.join(', ') }));
  };

  const handleAddCustomPartner = () => {
    const name = registerCustomPartner(customPartnerInput);
    if (!name) return;
    if (!selectedPartners.includes(name)) {
      const next = [...selectedPartners, name];
      setForm((p) => ({ ...p, partnerAgency: next.join(', ') }));
    }
    setCustomPartnerInput('');
  };

  const toggleAspectPartner = (aspectKey: OnePlanAspectKey, agency: string) => {
    setForm((p) => {
      const current = p.onePlan[aspectKey].partners || [];
      const next = current.includes(agency)
        ? current.filter((item) => item !== agency)
        : [...current, agency];
      return {
        ...p,
        onePlan: {
          ...p.onePlan,
          [aspectKey]: {
            ...p.onePlan[aspectKey],
            partners: next,
          },
        },
      };
    });
  };

  const handleAddCustomAspectPartner = (aspectKey: OnePlanAspectKey) => {
    const name = registerCustomPartner(aspectCustomPartnerInput);
    if (!name) return;
    setForm((p) => {
      const current = p.onePlan[aspectKey].partners || [];
      if (current.includes(name)) return p;
      return {
        ...p,
        onePlan: {
          ...p.onePlan,
          [aspectKey]: {
            ...p.onePlan[aspectKey],
            partners: [...current, name],
          },
        },
      };
    });
    setAspectCustomPartnerInput('');
  };

  const handleProvinceSelect = (code: string) => {
    const prov = sortedProvinces.find((p) => p.code === code);
    setGeoCodes({
      provinceCode: code,
      districtCode: '',
      subdistrictCode: '',
    });
    setForm((p) => ({
      ...p,
      address: {
        ...p.address,
        province: prov?.name_th || '',
        district: '',
        subDistrict: '',
        postalCode: '',
      },
    }));
  };

  const handleDistrictSelect = (code: string) => {
    const dist = districtOptions.find((d) => d.code === code);
    const subs = code ? getThaiSubdistricts(code) : [];
    const uniquePostalCodes = Array.from(
      new Set(subs.flatMap((s) => s.postal_codes))
    );
    const autoPostal = uniquePostalCodes.length === 1 ? uniquePostalCodes[0] : '';

    setGeoCodes((prev) => ({
      ...prev,
      districtCode: code,
      subdistrictCode: '',
    }));
    setForm((p) => ({
      ...p,
      address: {
        ...p.address,
        district: dist?.name_th || '',
        subDistrict: '',
        postalCode: autoPostal,
      },
    }));
  };

  const handleSubdistrictSelect = (code: string) => {
    const sub = subdistrictOptions.find((s) => s.code === code);
    setGeoCodes((prev) => ({
      ...prev,
      subdistrictCode: code,
    }));
    setForm((p) => ({
      ...p,
      address: {
        ...p.address,
        subDistrict: sub?.name_th || '',
        postalCode: sub?.postal_codes[0] || p.address.postalCode,
      },
    }));
  };

  const handlePostalCodeChange = (rawVal: string) => {
    const cleaned = rawVal.replace(/\D/g, '').slice(0, 5);
    if (cleaned.length === 5) {
      const matches = findThaiSubdistrictsByPostalCode(cleaned);
      if (matches.length > 0) {
        const provCodes = new Set(matches.map((m) => m.province_code));
        const distCodes = new Set(matches.map((m) => m.district_code));
        const pCode = provCodes.size === 1 ? matches[0].province_code : '';
        const dCode = distCodes.size === 1 ? matches[0].district_code : '';
        const sCode = matches.length === 1 ? matches[0].code : '';

        const provObj = pCode
          ? sortedProvinces.find((p) => p.code === pCode)
          : undefined;
        const distObj =
          pCode && dCode
            ? getThaiDistricts(pCode).find((d) => d.code === dCode)
            : undefined;
        const subObj = sCode ? matches[0] : undefined;

        setGeoCodes({
          provinceCode: pCode,
          districtCode: dCode,
          subdistrictCode: sCode,
        });
        setForm((p) => ({
          ...p,
          address: {
            ...p.address,
            postalCode: cleaned,
            province: provObj ? provObj.name_th : p.address.province,
            district: distObj ? distObj.name_th : dCode ? p.address.district : '',
            subDistrict: subObj ? subObj.name_th : matches.length === 1 ? p.address.subDistrict : '',
          },
        }));
        return;
      }
    }
    setForm((p) => ({
      ...p,
      address: { ...p.address, postalCode: cleaned },
    }));
  };

  const handleQuickSetSadao = () => {
    setGeoCodes({
      provinceCode: '90',
      districtCode: '9010',
      subdistrictCode: '',
    });
    setForm((p) => ({
      ...p,
      address: {
        ...p.address,
        province: 'สงขลา',
        district: 'สะเดา',
        subDistrict: '',
        postalCode: '',
      },
    }));
  };

  const liveAnomalies = useMemo(
    () => detectRecordAnomalies(form, allRecords),
    [form, allRecords]
  );

  const childGroupSummary = useMemo(() => {
    return {
      '0-5 ปี': form.children.filter((c) => c.ageGroup === '0-5 ปี').length,
      '6-12 ปี': form.children.filter((c) => c.ageGroup === '6-12 ปี').length,
      '13-18 ปี': form.children.filter((c) => c.ageGroup === '13-18 ปี').length,
      '18 ปีขึ้นไป': form.children.filter((c) => c.ageGroup === '18 ปีขึ้นไป').length,
    };
  }, [form.children]);

  const computeAgeFromParts = (
    day: number | '',
    month: number | '',
    yearBE: number | ''
  ): number | '' => {
    if (yearBE === '') return '';
    if (day !== '' && month !== '') {
      const formatted = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${yearBE}`;
      return calculateAgeFromBirthDate(formatted);
    }
    const approx = currentYearBE - Number(yearBE);
    return approx >= 0 && approx <= 120 ? approx : '';
  };

  const handleBirthPartsChange = (
    part: 'day' | 'month' | 'yearBE',
    val: string
  ) => {
    const next = {
      ...birthParts,
      [part]: val === '' ? '' : Number(val),
    };
    setBirthParts(next);

    const formatted =
      next.day !== '' && next.month !== '' && next.yearBE !== ''
        ? `${String(next.day).padStart(2, '0')}/${String(next.month).padStart(2, '0')}/${next.yearBE}`
        : next.yearBE !== ''
          ? `00/${next.month !== '' ? String(next.month).padStart(2, '0') : '00'}/${next.yearBE}`
          : '';

    const computedAge = computeAgeFromParts(next.day, next.month, next.yearBE);

    setForm((prev) => ({
      ...prev,
      birthDate: formatted,
      age: computedAge !== '' ? computedAge : next.yearBE === '' ? '' : prev.age,
    }));
  };

  const toggleArrayItem = (arr: string[], item: string): string[] =>
    arr.includes(item) ? arr.filter((x) => x !== item) : [...arr, item];

  const handleVulnerabilityToggle = (item: string) => {
    setVulnLimitNotice(false);
    if (form.vulnerabilities.includes(item)) {
      setForm((prev) => ({
        ...prev,
        vulnerabilities: prev.vulnerabilities.filter((v) => v !== item),
      }));
    } else {
      if (form.vulnerabilities.length >= 3) {
        setVulnLimitNotice(true);
        return;
      }
      setForm((prev) => ({
        ...prev,
        vulnerabilities: [...prev.vulnerabilities, item],
      }));
    }
  };

  const handleAddChild = () => {
    const newChild: ChildSituation = {
      id: crypto.randomUUID(),
      childOrder: form.children.length + 1,
      gender: 'ชาย',
      age: '',
      ageGroup: '6-12 ปี',
      educationStatus: 'กำลังศึกษา',
      educationLevelDetail: '',
      situation: '',
      needsSupport: '',
    };
    setForm((prev) => ({
      ...prev,
      hasChildren: true,
      children: [...prev.children, newChild],
    }));
  };

  const handleUpdateChild = (
    id: string,
    patch: Partial<ChildSituation>
  ) => {
    setForm((prev) => ({
      ...prev,
      children: prev.children.map((c) => {
        if (c.id !== id) return c;
        const updated = { ...c, ...patch };
        if ('age' in patch) {
          updated.ageGroup = getAgeGroupFromAge(updated.age);
        }
        return updated;
      }),
    }));
  };

  const handleRemoveChild = (id: string) => {
    setForm((prev) => {
      const remaining = prev.children
        .filter((c) => c.id !== id)
        .map((c, idx) => ({ ...c, childOrder: idx + 1 }));
      return {
        ...prev,
        children: remaining,
      };
    });
  };

  const handlePrefillOnePlanFromSurvey = () => {
    setForm((prev) => {
      const next = { ...prev, onePlan: { ...prev.onePlan } };
      if (!next.onePlan.finance.currentSituation.trim()) {
        next.onePlan.finance = {
          ...next.onePlan.finance,
          currentSituation: `รายได้ครัวเรือน ${prev.householdMonthlyIncome.toLocaleString()} บ./เดือน (${(prev.householdMonthlyIncome * 12).toLocaleString()} บ./ปี) รายจ่าย ${prev.householdMonthlyExpense.toLocaleString()} บ./เดือน หนี้สินรวม ${prev.householdDebt.toLocaleString()} บ. ${prev.learnerHasSavings ? `มีเงินออม ${prev.learnerSavingsAmount.toLocaleString()} บ.` : 'ไม่มีเงินออม'}`,
        };
      }
      if (!next.onePlan.occupationIncome.currentSituation.trim()) {
        const occ = prev.hasMainOccupation
          ? prev.mainOccupation || prev.mainOccupationCategory
          : 'ไม่มีอาชีพหลัก';
        next.onePlan.occupationIncome = {
          ...next.onePlan.occupationIncome,
          currentSituation: `อาชีพหลัก: ${occ}${prev.hasSecondaryOccupation && prev.secondaryOccupation ? ` / อาชีพเสริม: ${prev.secondaryOccupation}` : ''} รายได้ส่วนตัว ${prev.learnerMonthlyIncome.toLocaleString()} บ./เดือน`,
          developmentNeed:
            prev.interestedOccupationDetail ||
            `สนใจพัฒนาอาชีพด้าน${prev.interestedOccupationCategory}`,
        };
      }
      if (!next.onePlan.education.currentSituation.trim() && prev.hasChildren && prev.children.length > 0) {
        const childDesc = prev.children
          .map(
            (c, i) =>
              `บุตรคนที่ ${i + 1} (${c.age !== '' ? `${c.age} ปี` : c.ageGroup}): ${c.educationStatus} ${c.situation}`
          )
          .join('; ');
        next.onePlan.education = {
          ...next.onePlan.education,
          currentSituation: `ผู้ร่วมเรียนรู้จบระดับ${prev.educationLevel} | ${childDesc}`,
        };
      }
      return next;
    });
  };

  const handleManualDraftClick = () => {
    hasChangesRef.current = true;
    const savedAt = onManualSaveDraft(formRef.current);
    setDraftSavedAt(savedAt);
    setManualDraftToast(true);
    window.setTimeout(() => setManualDraftToast(false), 3000);
  };

  const handleBackClick = () => {
    didSubmitOrDiscardRef.current = true;
    onPauseAndBack(formRef.current, hasChangesRef.current);
  };

  const handleDiscardClick = () => {
    didSubmitOrDiscardRef.current = true;
    onDiscardDraft(formRef.current.id, hasChangesRef.current);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    didSubmitOrDiscardRef.current = true;
    const cleaned: SurveyRecord = {
      ...form,
      updatedAt: new Date().toISOString(),
      syncStatus: 'pending',
    };
    onSave(cleaned);
  };

  const formattedDraftTime = draftSavedAt
    ? new Date(draftSavedAt).toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-12">
      {/* Sticky Top Pastel Action Bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-gradient-to-r from-[#C8EBE2] via-[#D3E3FB] to-[#E3D9FC] px-5 py-3.5 shadow-sm backdrop-blur-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            กลับ
          </button>
          <div>
            <h1 className="text-base font-bold text-slate-950 sm:text-lg">
              {isEditing
                ? `แก้ไขแบบสำรวจ: ${form.fullName || 'ไม่ระบุชื่อ'}`
                : 'บันทึกแบบสำรวจผู้ร่วมเรียนรู้และ One Plan ใหม่'}
            </h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-800">
              <span>พื้นที่อำเภอสะเดา จังหวัดสงขลา</span>
              <span className="inline-flex items-center gap-1 font-semibold text-teal-950">
                <Clock className="h-3 w-3" />
                {formattedDraftTime
                  ? `บันทึกร่างอัตโนมัติแล้วเมื่อ ${formattedDraftTime} น.`
                  : 'ระบบจะบันทึกร่างอัตโนมัติระหว่างกรอก'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {manualDraftToast && (
            <span className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-[#C7F2DD] px-2.5 py-1 text-xs font-bold text-emerald-950">
              <CheckCircle2 className="h-3.5 w-3.5" />
              บันทึกร่างแล้ว
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              const el = document.getElementById('household-link-section');
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }}
            className={`whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs sm:text-sm font-semibold cursor-pointer ${
              form.hasHouseholdLink && form.linkedLearnerId
                ? 'border-indigo-400 bg-[#D0CAFF] text-indigo-950'
                : 'border-indigo-300 bg-[#E0DCFF] text-indigo-950 hover:bg-[#D0CAFF]'
            }`}
          >
            <Link2 className="h-4 w-4 shrink-0" />
            การเชื่อมโยงครัวเรือน
          </button>
          <button
            type="button"
            onClick={handleManualDraftClick}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FBE0A3] px-3.5 py-2 text-xs sm:text-sm font-semibold text-amber-950 hover:bg-[#F8D382] cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4 shrink-0 text-amber-800" />
            บันทึกร่าง
          </button>
          <button
            type="button"
            onClick={handleDiscardClick}
            className="whitespace-nowrap shrink-0 rounded-lg border border-rose-300 bg-[#FAD4DD] px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-950 hover:bg-[#F6BECB] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg border border-teal-400 bg-[#A9E4D5] px-5 py-2 text-xs sm:text-sm font-bold text-teal-950 hover:bg-[#90DAC7] cursor-pointer"
          >
            <Save className="h-4 w-4 shrink-0 text-teal-900" />
            บันทึกข้อมูลแบบสำรวจ
          </button>
        </div>
      </div>

      {/* Restored Draft Notice */}
      {restoredFromDraftAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-300 bg-[#D1F2E9] px-4 py-3 text-xs text-teal-950 shadow-xs">
          <div className="flex items-center gap-2 font-semibold">
            <FileCheck2 className="h-4 w-4 shrink-0 text-teal-800" />
            <span>
              กู้คืนข้อมูลร่างที่กรอกค้างไว้เรียบร้อยแล้ว (บันทึกร่างล่าสุดเมื่อ{' '}
              {new Date(restoredFromDraftAt).toLocaleString('th-TH', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
              ) สามารถกรอกต่อได้ทันที
            </span>
          </div>
        </div>
      )}

      {/* Live Anomaly & Completeness Highlight Banner */}
      {liveAnomalies.length > 0 && (
        <div className="rounded-xl border border-amber-400 bg-[#FDE7BA] p-4 shadow-xs">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
            <AlertTriangle className="h-4 w-4 text-amber-800" />
            จุดสังเกตข้อมูลที่ยังไม่สมบูรณ์หรือควรตรวจสอบ ({liveAnomalies.length} จุด)
          </div>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 text-xs text-amber-950 md:grid-cols-2">
            {liveAnomalies.map((a) => (
              <li
                key={a.id}
                className={`flex items-start gap-1.5 rounded-md border px-2.5 py-1.5 ${
                  a.severity === 'error'
                    ? 'border-rose-300 bg-[#FFDCE5] text-rose-950'
                    : 'border-amber-300 bg-white/90 text-amber-950'
                }`}
              >
                <span className="font-bold shrink-0">
                  [{a.severity === 'error' ? 'ผิดพลาด' : 'ตรวจสอบ'} · {a.field}]
                </span>
                <span>{a.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Section 0: พื้นที่ดำเนินงาน & กลุ่มเป้าหมาย (Pastel Sky Mint) */}
      <section className="rounded-xl border border-sky-300 bg-[#DCEBFC] p-6 shadow-xs">
        <h2 className="border-b border-sky-300/80 pb-3 text-base font-bold text-sky-950">
          พื้นที่ดำเนินงานและประเภทกลุ่มผู้ร่วมเรียนรู้
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="block text-sm font-semibold text-slate-800">
              หน่วยพื้นที่ดำเนินงาน (อำเภอสะเดา จังหวัดสงขลา) *
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              {OPERATIONAL_UNITS.map((unit) => (
                <label
                  key={unit}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                    form.operationalUnit === unit
                      ? 'border-teal-400 bg-[#DFF6EF] font-semibold text-teal-950'
                      : 'border-sky-200/80 bg-white text-slate-700 hover:bg-sky-50/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="operationalUnit"
                    value={unit}
                    checked={form.operationalUnit === unit}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        operationalUnit: unit as OperationalUnit,
                      }))
                    }
                    className="accent-teal-700"
                  />
                  <span>{unit}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800">
              ประเภทกลุ่มผู้ร่วมเรียนรู้ *
            </label>
            <div className="mt-2 space-y-2.5">
              {(Object.keys(TARGET_GROUP_LABELS) as TargetGroup[]).map((key) => (
                <label
                  key={key}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                    form.targetGroup === key
                      ? 'border-indigo-400 bg-[#EBE8FF] font-semibold text-indigo-950'
                      : 'border-sky-200/80 bg-white text-slate-700 hover:bg-sky-50/50'
                  }`}
                >
                  <input
                    type="radio"
                    name="targetGroup"
                    value={key}
                    checked={form.targetGroup === key}
                    onChange={() =>
                      setForm((p) => ({ ...p, targetGroup: key }))
                    }
                    className="mt-0.5 accent-indigo-700"
                  />
                  <span>{TARGET_GROUP_LABELS[key]}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 0.5: การเชื่อมโยงครัวเรือน (Pastel Lavender) */}
      <section
        id="household-link-section"
        className="rounded-xl border border-indigo-300 bg-[#E3DFFD] p-6 space-y-4 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <Link2 className="h-5 w-5 text-[#0D5C63]" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                การเชื่อมโยงครัวเรือน (1 ครัวเรือน มีผู้ร่วมเรียนรู้ไม่เกิน 2 คน)
              </h2>
              <p className="text-xs text-slate-500">
                เลือกว่าผู้ร่วมเรียนรู้รายนี้มีการเชื่อมโยงกับผู้ร่วมเรียนรู้อีก 1 คนในครัวเรือนเดียวกันหรือไม่
              </p>
            </div>
          </div>
          {form.hasHouseholdLink && form.linkedLearnerId && (
            <span className="text-xs font-bold text-[#0D5C63]">
              จับคู่เชื่อมโยงแล้ว ✓
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-4 py-3 text-sm transition-colors ${
              !form.hasHouseholdLink
                ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <input
              type="radio"
              name="formHasHouseholdLink"
              checked={!form.hasHouseholdLink}
              onChange={() =>
                setForm((p) => ({
                  ...p,
                  hasHouseholdLink: false,
                  linkedLearnerId: '',
                  householdLinkRelation: '',
                }))
              }
              className="accent-[#0D5C63]"
            />
            <Unlink className="h-4 w-4 shrink-0" />
            <span>ไม่มีการเชื่อมโยงครัวเรือน</span>
          </label>

          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-4 py-3 text-sm transition-colors ${
              form.hasHouseholdLink
                ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <input
              type="radio"
              name="formHasHouseholdLink"
              checked={Boolean(form.hasHouseholdLink)}
              onChange={() =>
                setForm((p) => ({
                  ...p,
                  hasHouseholdLink: true,
                }))
              }
              className="accent-[#0D5C63]"
            />
            <Users className="h-4 w-4 shrink-0" />
            <span>มี — เชื่อมโยงกับผู้ร่วมเรียนรู้คนอื่นในระบบ</span>
          </label>
        </div>

        {form.hasHouseholdLink && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            {(() => {
              const otherLearners = allRecords
                .filter((r) => !r.deleted && r.id !== form.id)
                .filter((r) => {
                  const q = partnerSearchQuery.trim().toLowerCase();
                  if (!q) return true;
                  return [
                    r.fullName,
                    r.phone,
                    r.operationalUnit,
                    r.address.houseNo,
                    r.address.moo,
                  ]
                    .join(' ')
                    .toLowerCase()
                    .includes(q);
                });

              const selectedPartner = allRecords.find(
                (r) => !r.deleted && r.id === form.linkedLearnerId
              );

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-800">
                      {selectedPartner
                        ? `กำลังจับคู่กับ: ${formatLearnerFullName(selectedPartner)} (${selectedPartner.operationalUnit})`
                        : 'กดเลือกรายชื่อผู้ร่วมเรียนรู้ในระบบเพื่อจับคู่เชื่อมโยง (เลือกได้ 1 คน)'}
                    </span>
                    <select
                      value={form.householdLinkRelation || ''}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdLinkRelation: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0D5C63] focus:outline-none"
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
                      value={partnerSearchQuery}
                      onChange={(e) => setPartnerSearchQuery(e.target.value)}
                      placeholder="ค้นหาชื่อผู้ร่วมเรียนรู้ พื้นที่ หรือบ้านเลขที่..."
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
                    />
                  </div>

                  {otherLearners.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">
                      ยังไม่มีรายชื่อผู้ร่วมเรียนรู้คนอื่นในระบบ หรือไม่พบรายชื่อที่ค้นหา
                    </p>
                  ) : (
                    <div className="grid max-h-56 grid-cols-1 gap-2 overflow-y-auto pr-1 md:grid-cols-2">
                      {otherLearners.map((cand) => {
                        const existingOther = getExistingThirdPartyPartner(
                          cand,
                          form.id,
                          allRecords
                        );
                        const isBlocked = Boolean(existingOther);
                        const isSelected = form.linkedLearnerId === cand.id;
                        return (
                          <button
                            key={cand.id}
                            type="button"
                            disabled={isBlocked}
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                hasHouseholdLink: true,
                                linkedLearnerId: cand.id,
                              }))
                            }
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                              isSelected
                                ? 'border-[#0D5C63] bg-teal-50'
                                : isBlocked
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 opacity-60'
                                  : 'cursor-pointer border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900">
                                {formatLearnerFullName(cand)}
                              </p>
                              <p className="truncate text-[11px] text-slate-500">
                                {cand.operationalUnit} · โทร {cand.phone || '-'}
                              </p>
                              {existingOther && (
                                <p className="truncate text-[11px] text-amber-700">
                                  จับคู่กับ {formatLearnerFullName(existingOther)} แล้ว
                                </p>
                              )}
                            </div>
                            <span
                              className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                                isSelected
                                  ? 'bg-[#0D5C63] text-white'
                                  : isBlocked
                                    ? 'text-slate-400'
                                    : 'border border-slate-300 text-slate-700'
                              }`}
                            >
                              {isSelected ? 'เลือกแล้ว ✓' : isBlocked ? 'เต็มแล้ว' : 'เลือก'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </section>

      {/* Section 1: ข้อมูลทั่วไปผู้ร่วมเรียนรู้ */}
      <section className="rounded-xl border border-teal-300 bg-white p-6 space-y-6 shadow-xs">
        <div className="-mx-6 -mt-6 rounded-t-xl border-b border-teal-300 bg-[#CBECE3] px-6 py-4">
          <h2 className="text-base font-bold text-teal-950">
            ส่วนที่ 1: ข้อมูลทั่วไปผู้ร่วมเรียนรู้
          </h2>
          <p className="text-xs font-medium text-teal-950/85">
            แบบสำรวจข้อมูลของผู้ร่วมเรียนรู้ โครงการส่งเสริมการเรียนรู้สำหรับประชากรวัยแรงงานนอกระบบ (ปี 2569)
          </p>
        </div>

        {/* 1.1 - 1.2 */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">
              1.1 คำนำหน้า
            </label>
            <select
              value={form.titlePrefix}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  titlePrefix: e.target.value as SurveyRecord['titlePrefix'],
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            >
              <option value="นาย">นาย</option>
              <option value="นาง">นาง</option>
              <option value="นางสาว">นางสาว</option>
              <option value="อื่นๆ">อื่นๆ (ระบุ)</option>
            </select>
            {form.titlePrefix === 'อื่นๆ' && (
              <input
                type="text"
                value={form.customTitlePrefix}
                onChange={(e) =>
                  setForm((p) => ({ ...p, customTitlePrefix: e.target.value }))
                }
                placeholder="ระบุคำนำหน้า"
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            )}
          </div>

          <div className="md:col-span-5">
            <label className="block text-xs font-semibold text-slate-700">
              ชื่อ-สกุล (ภาษาไทย) *
            </label>
            <input
              type="text"
              required
              value={form.fullName}
              onChange={(e) =>
                setForm((p) => ({ ...p, fullName: e.target.value }))
              }
              placeholder="กรอกชื่อและนามสกุล"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          </div>

          <div className="md:col-span-5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                1.2 เลขประจำตัวบัตรประชาชน / บัตรรัฐ
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={!form.hasNationalId}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, hasNationalId: !e.target.checked }))
                  }
                  className="accent-[#0D5C63]"
                />
                ไม่มีบัตรประชาชน
              </label>
            </div>
            <input
              type="text"
              maxLength={13}
              value={form.nationalId}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  nationalId: e.target.value.replace(/\D/g, ''),
                }))
              }
              placeholder={
                form.hasNationalId
                  ? 'เลขประจำตัวประชาชน 13 หลัก'
                  : 'เลขบัตรที่หน่วยงานรัฐออกให้'
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
            />
            {!form.hasNationalId && (
              <input
                type="text"
                value={form.govCardType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, govCardType: e.target.value }))
                }
                placeholder="โปรดระบุประเภทของบัตร (กรณีไม่มีบัตรประชาชน)"
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            )}
          </div>
        </div>

        {/* 1.3 เพศ + 1.4 วันเกิด/อายุ */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-700">
              1.3 เพศ
            </label>
            <div className="mt-1.5 flex gap-2">
              {(['ชาย', 'หญิง', 'ไม่ระบุ'] as const).map((g) => (
                <label
                  key={g}
                  className={`flex flex-1 cursor-pointer items-center justify-center rounded-lg border py-2 text-sm ${
                    form.gender === g
                      ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                      : 'border-slate-300 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="gender"
                    checked={form.gender === g}
                    onChange={() => setForm((p) => ({ ...p, gender: g }))}
                    className="sr-only"
                  />
                  {g}
                </label>
              ))}
            </div>
          </div>

          <div className="md:col-span-6">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700">
                1.4 วัน/เดือน/ปีเกิด (พ.ศ.)
              </label>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={form.birthDateUnknown}
                  onChange={(e) => {
                    const unknown = e.target.checked;
                    const recomputed = !unknown
                      ? computeAgeFromParts(
                          birthParts.day,
                          birthParts.month,
                          birthParts.yearBE
                        )
                      : '';
                    setForm((p) => ({
                      ...p,
                      birthDateUnknown: unknown,
                      age: !unknown && recomputed !== '' ? recomputed : p.age,
                    }));
                  }}
                  className="accent-[#0D5C63]"
                />
                ไม่ทราบ/จำไม่ได้
              </label>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              <select
                disabled={form.birthDateUnknown}
                value={birthParts.day}
                onChange={(e) => handleBirthPartsChange('day', e.target.value)}
                aria-label="วันเกิด"
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs sm:text-sm disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">วัน</option>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                disabled={form.birthDateUnknown}
                value={birthParts.month}
                onChange={(e) => handleBirthPartsChange('month', e.target.value)}
                aria-label="เดือนเกิด"
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs sm:text-sm disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">เดือน</option>
                {THAI_MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                disabled={form.birthDateUnknown}
                value={birthParts.yearBE}
                onChange={(e) => handleBirthPartsChange('yearBE', e.target.value)}
                aria-label="ปีเกิด พ.ศ."
                className="rounded-lg border border-slate-300 bg-white px-2 py-2 font-mono text-xs sm:text-sm tabular-nums disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">พ.ศ.</option>
                {Array.from({ length: 100 }, (_, i) => currentYearBE - i).map(
                  (yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between gap-1">
              <label className="block text-xs font-semibold text-slate-700">
                อายุ (ปี) *
              </label>
              {!form.birthDateUnknown && birthParts.yearBE !== '' && (
                <span className="text-[11px] font-medium text-[#0D5C63]">
                  อัตโนมัติ
                </span>
              )}
            </div>
            <input
              type="number"
              min={0}
              max={120}
              readOnly={!form.birthDateUnknown && birthParts.yearBE !== ''}
              value={form.age}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  age: e.target.value === '' ? '' : Number(e.target.value),
                }))
              }
              placeholder="ปี"
              className={`mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none ${
                !form.birthDateUnknown && birthParts.yearBE !== ''
                  ? 'bg-teal-50/50 font-semibold text-[#0D5C63]'
                  : 'bg-white'
              }`}
            />
          </div>
        </div>

        {/* 1.5 ที่อยู่ + 1.6 เบอร์โทร */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">
              1.5 ที่อยู่ (ปัจจุบัน)
            </label>
            {(geoCodes.provinceCode !== '90' || geoCodes.districtCode !== '9010') && (
              <button
                type="button"
                onClick={handleQuickSetSadao}
                className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-medium text-[#0D5C63] hover:bg-teal-100 cursor-pointer"
              >
                <MapPin className="h-3 w-3" />
                ตั้งค่าพื้นที่ อ.สะเดา จ.สงขลา
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                บ้านเลขที่
              </label>
              <input
                type="text"
                value={form.address.houseNo}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    address: { ...p.address, houseNo: e.target.value },
                  }))
                }
                placeholder="บ้านเลขที่"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                หมู่ที่
              </label>
              <input
                type="text"
                value={form.address.moo}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    address: { ...p.address, moo: e.target.value },
                  }))
                }
                placeholder="หมู่ที่"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                ซอย
              </label>
              <input
                type="text"
                value={form.address.soi}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    address: { ...p.address, soi: e.target.value },
                  }))
                }
                placeholder="ซอย"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                ถนน
              </label>
              <input
                type="text"
                value={form.address.road}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    address: { ...p.address, road: e.target.value },
                  }))
                }
                placeholder="ถนน"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-slate-900">
                จังหวัด *
              </label>
              <select
                value={geoCodes.provinceCode}
                onChange={(e) => handleProvinceSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">-- เลือกจังหวัด --</option>
                {!geoCodes.provinceCode && form.address.province && (
                  <option value="" disabled>
                    {form.address.province}
                  </option>
                )}
                {sortedProvinces.map((prov) => (
                  <option key={prov.code} value={prov.code}>
                    {prov.name_th}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-900">
                อำเภอ / เขต *
              </label>
              <select
                disabled={!geoCodes.provinceCode}
                value={geoCodes.districtCode}
                onChange={(e) => handleDistrictSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">
                  {geoCodes.provinceCode
                    ? '-- เลือกอำเภอ/เขต --'
                    : 'เลือกจังหวัดก่อน'}
                </option>
                {!geoCodes.districtCode && form.address.district && (
                  <option value="" disabled>
                    {form.address.district}
                  </option>
                )}
                {districtOptions.map((dist) => (
                  <option key={dist.code} value={dist.code}>
                    {dist.name_th}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-900">
                ตำบล / แขวง *
              </label>
              <select
                disabled={!geoCodes.districtCode}
                value={geoCodes.subdistrictCode}
                onChange={(e) => handleSubdistrictSelect(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
              >
                <option value="">
                  {geoCodes.districtCode
                    ? '-- เลือกตำบล/แขวง --'
                    : 'เลือกอำเภอก่อน'}
                </option>
                {!geoCodes.subdistrictCode && form.address.subDistrict && (
                  <option value="" disabled>
                    {form.address.subDistrict}
                  </option>
                )}
                {subdistrictOptions.map((sub) => (
                  <option key={sub.code} value={sub.code}>
                    {sub.name_th}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-900">
                  รหัสไปรษณีย์
                </label>
                {selectedSubdistrictObj && (
                  <span className="text-[11px] font-medium text-[#0D5C63]">
                    อัตโนมัติ
                  </span>
                )}
              </div>
              <input
                type="text"
                maxLength={5}
                value={form.address.postalCode}
                onChange={(e) => handlePostalCodeChange(e.target.value)}
                placeholder="เช่น 90120"
                className={`mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none ${
                  selectedSubdistrictObj
                    ? 'bg-teal-50/50 font-semibold text-[#0D5C63]'
                    : 'bg-white'
                }`}
              />
              {selectedSubdistrictObj &&
                selectedSubdistrictObj.postal_codes.length > 1 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="text-[10px] text-slate-500">เลือก:</span>
                    {selectedSubdistrictObj.postal_codes.map((pc) => (
                      <button
                        key={pc}
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            address: { ...p.address, postalCode: pc },
                          }))
                        }
                        className={`rounded border px-1.5 py-0.5 font-mono text-[10px] cursor-pointer ${
                          form.address.postalCode === pc
                            ? 'border-[#0D5C63] bg-[#0D5C63] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {pc}
                      </button>
                    ))}
                  </div>
                )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                1.6 เบอร์โทรศัพท์ผู้ร่วมเรียนรู้
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="08X-XXX-XXXX"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                1.7 ชื่อบุคคลใกล้ชิดที่ติดต่อได้
              </label>
              <input
                type="text"
                value={form.emergencyContact.name}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    emergencyContact: {
                      ...p.emergencyContact,
                      name: e.target.value,
                    },
                  }))
                }
                placeholder="ชื่อผู้ติดต่อ"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  เบอร์ผู้ติดต่อ
                </label>
                <input
                  type="tel"
                  value={form.emergencyContact.phone}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      emergencyContact: {
                        ...p.emergencyContact,
                        phone: e.target.value,
                      },
                    }))
                  }
                  placeholder="เบอร์โทร"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0D5C63] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  ความสัมพันธ์
                </label>
                <select
                  value={form.emergencyContact.relationship}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      emergencyContact: {
                        ...p.emergencyContact,
                        relationship: e.target.value as SurveyRecord['emergencyContact']['relationship'],
                      },
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
                >
                  <option value="">เลือก...</option>
                  <option value="พ่อ หรือ แม่">พ่อ หรือ แม่</option>
                  <option value="ญาติ">ญาติ</option>
                  <option value="พี่ หรือ น้อง">พี่ หรือ น้อง</option>
                  <option value="เพื่อน">เพื่อน</option>
                  <option value="ครู หรืออาจารย์">ครู หรืออาจารย์</option>
                  <option value="พี่เลี้ยง">พี่เลี้ยง</option>
                  <option value="อื่นๆ">อื่นๆ</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 1.8 การศึกษา & 1.9 สถานภาพสมรส & สมาชิกครัวเรือน */}
        <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              1.8 การศึกษาของผู้ร่วมเรียนรู้
            </label>
            <select
              value={form.educationLevel}
              onChange={(e) =>
                setForm((p) => ({ ...p, educationLevel: e.target.value }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            >
              {EDUCATION_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              1.9 สถานภาพสมรส (ตามจริง)
            </label>
            <select
              value={form.maritalStatus}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  maritalStatus: e.target.value as SurveyRecord['maritalStatus'],
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            >
              <option value="โสด">โสด</option>
              <option value="สมรส/อยู่ด้วยกัน">สมรส / อยู่ด้วยกัน</option>
              <option value="สมรส/แยกกันอยู่">สมรส / แยกกันอยู่</option>
              <option value="หม้าย (คู่สมรสเสียชีวิต)">
                หม้าย (คู่สมรสเสียชีวิต)
              </option>
              <option value="หย่าร้าง/แยกกันอยู่">หย่าร้าง / แยกกันอยู่</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              จำนวนสมาชิกในครัวเรือนทั้งหมด (คน) *
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={form.householdMemberCount}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  householdMemberCount: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
            />
          </div>
        </div>

        {/* 1.10 บุตรแยกเป็นรายบุคคล (ไม่ต้องระบุชื่อ) */}
        <div className="border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                1.10 ปัจจุบันท่านมีบุตรหรือไม่ (กรอกสถานการณ์บุตรแยกเป็นรายบุคคล โดยไม่ต้องระบุชื่อ)
              </h3>
              <p className="text-xs text-slate-500">
                ระบบจะนับจำนวนแยกตามช่วงอายุ (0–5 ปี, 6–12 ปี, 13–18 ปี, 18 ปีขึ้นไป) ให้อัตโนมัติ
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, hasChildren: false, children: [] }))
                }
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  !form.hasChildren
                    ? 'border-[#0D5C63] bg-teal-50 text-[#0D5C63]'
                    : 'border-slate-300 text-slate-700'
                }`}
              >
                ไม่มีบุตร
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!form.hasChildren && form.children.length === 0) {
                    handleAddChild();
                  } else {
                    setForm((p) => ({ ...p, hasChildren: true }));
                  }
                }}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  form.hasChildren
                    ? 'border-[#0D5C63] bg-teal-50 text-[#0D5C63]'
                    : 'border-slate-300 text-slate-700'
                }`}
              >
                มีบุตร ({form.children.length} คน)
              </button>
            </div>
          </div>

          {form.hasChildren && (
            <div className="mt-4 space-y-4">
              {/* Auto-counted age brackets */}
              <div className="grid grid-cols-2 gap-2.5 rounded-lg bg-slate-50 p-3 sm:grid-cols-4 text-xs">
                {(['0-5 ปี', '6-12 ปี', '13-18 ปี', '18 ปีขึ้นไป'] as ChildAgeGroup[]).map(
                  (grp) => (
                    <div
                      key={grp}
                      className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2"
                    >
                      <span className="text-slate-600">อายุ {grp}</span>
                      <span className="font-mono font-bold text-[#0D5C63] tabular-nums">
                        {childGroupSummary[grp]} คน
                      </span>
                    </div>
                  )
                )}
              </div>

              {form.children.map((child, idx) => (
                <div
                  key={child.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900">
                      บุตรคนที่ {idx + 1} (ไม่ระบุชื่อ)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveChild(child.id)}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      ลบรายการ
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        เพศ
                      </label>
                      <select
                        value={child.gender}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            gender: e.target.value as ChildSituation['gender'],
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="ชาย">ชาย</option>
                        <option value="หญิง">หญิง</option>
                        <option value="ไม่ระบุ">ไม่ระบุ</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        อายุ (ปี)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={70}
                        value={child.age}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            age:
                              e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        placeholder="เช่น 8"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        สถานะการศึกษา
                      </label>
                      <select
                        value={child.educationStatus}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            educationStatus: e.target
                              .value as ChildEducationStatus,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      >
                        <option value="ยังไม่ถึงเกณฑ์เรียน">
                          ยังไม่ถึงเกณฑ์เรียน
                        </option>
                        <option value="กำลังศึกษา">กำลังศึกษา</option>
                        <option value="หลุดระบบการศึกษา">
                          หลุดระบบการศึกษา
                        </option>
                        <option value="จบการศึกษาแล้ว">จบการศึกษาแล้ว</option>
                        <option value="ไม่ได้รับการศึกษา">
                          ไม่ได้รับการศึกษา
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        ระดับชั้น / รายละเอียด
                      </label>
                      <input
                        type="text"
                        value={child.educationLevelDetail}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            educationLevelDetail: e.target.value,
                          })
                        }
                        placeholder="เช่น ป.4, ม.2, ศพด."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        สถานการณ์ปัจจุบันของบุตรรายนี้ *
                      </label>
                      <textarea
                        rows={2}
                        value={child.situation}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            situation: e.target.value,
                          })
                        }
                        placeholder="ระบุสภาพความเป็นอยู่ การเรียน สุขภาพ หรือปัญหาที่พบ..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700">
                        สิ่งที่ต้องการช่วยเหลือ / แนวทางดูแล
                      </label>
                      <textarea
                        rows={2}
                        value={child.needsSupport}
                        onChange={(e) =>
                          handleUpdateChild(child.id, {
                            needsSupport: e.target.value,
                          })
                        }
                        placeholder="เช่น ทุนการศึกษา กสศ., เงินสงเคราะห์เด็ก, สิทธิสวัสดิการ..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddChild}
                className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#0D5C63] bg-teal-50/50 px-4 py-2 text-xs font-semibold text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                เพิ่มข้อมูลบุตรคนที่ {form.children.length + 1}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Section 1.11 - 1.14: อาชีพ และการเงินบุคคล/ครัวเรือน */}
      <section className="rounded-xl border border-amber-300 bg-white p-6 space-y-6 shadow-xs">
        <div className="-mx-6 -mt-6 rounded-t-xl border-b border-amber-300 bg-[#FCE7C2] px-6 py-4">
          <h2 className="text-base font-bold text-amber-950">
            อาชีพปัจจุบัน รายได้-รายจ่าย หนี้สิน เงินออม และความช่วยเหลือปี 2569
          </h2>
        </div>

        {/* 1.11 อาชีพหลัก / อาชีพเสริม */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-900">
                1.11 อาชีพหลักของผู้ร่วมเรียนรู้
              </label>
              <div className="flex gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    checked={!form.hasMainOccupation}
                    onChange={() =>
                      setForm((p) => ({ ...p, hasMainOccupation: false }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  ไม่มี
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    checked={form.hasMainOccupation}
                    onChange={() =>
                      setForm((p) => ({ ...p, hasMainOccupation: true }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  มี
                </label>
              </div>
            </div>
            {form.hasMainOccupation && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={form.mainOccupation}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, mainOccupation: e.target.value }))
                  }
                  placeholder="ระบุอาชีพหลัก เช่น รับจ้างกรีดยาง"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
                />
                <select
                  value={form.mainOccupationCategory}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      mainOccupationCategory: e.target.value as OccupationCategory,
                    }))
                  }
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
                >
                  {OCCUPATION_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      หมวด: {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-slate-900">
                อาชีพเสริม (ถ้ามี)
              </label>
              <div className="flex gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    checked={!form.hasSecondaryOccupation}
                    onChange={() =>
                      setForm((p) => ({ ...p, hasSecondaryOccupation: false }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  ไม่มี
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="radio"
                    checked={form.hasSecondaryOccupation}
                    onChange={() =>
                      setForm((p) => ({ ...p, hasSecondaryOccupation: true }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  มี
                </label>
              </div>
            </div>
            {form.hasSecondaryOccupation && (
              <input
                type="text"
                value={form.secondaryOccupation}
                onChange={(e) =>
                  setForm((p) => ({ ...p, secondaryOccupation: e.target.value }))
                }
                placeholder="ระบุอาชีพเสริม เช่น ขายขนม ปลูกผัก"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
              />
            )}
          </div>
        </div>

        {/* 1.12 การเงินผู้ร่วมเรียนรู้ (คนเดียว) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            1.12 รายได้-รายจ่าย หนี้สิน และเงินออม ของผู้ร่วมเรียนรู้ (คนเดียว)
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* รายได้ผู้ร่วมเรียนรู้ */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  รายได้ต่อเดือน (ผู้ร่วมเรียนรู้)
                </label>
                <span className="font-mono text-xs font-semibold text-[#0D5C63] tabular-nums">
                  ต่อปีอัตโนมัติ: {(form.learnerMonthlyIncome * 12).toLocaleString()} บาท
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.learnerMonthlyIncome}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      learnerMonthlyIncome: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท/เดือน
                </span>
              </div>
              <input
                type="text"
                value={form.learnerIncomeSourceDetail}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    learnerIncomeSourceDetail: e.target.value,
                  }))
                }
                placeholder="รายละเอียดที่มาของรายได้เพิ่มเติม..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            {/* รายจ่ายผู้ร่วมเรียนรู้ */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  รายจ่ายต่อเดือน (ผู้ร่วมเรียนรู้)
                </label>
                <span className="font-mono text-xs font-semibold text-rose-700 tabular-nums">
                  ต่อปีอัตโนมัติ: {(form.learnerMonthlyExpense * 12).toLocaleString()} บาท
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.learnerMonthlyExpense}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      learnerMonthlyExpense: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท/เดือน
                </span>
              </div>
              <input
                type="text"
                value={form.learnerExpenseDetail}
                onChange={(e) =>
                  setForm((p) => ({ ...p, learnerExpenseDetail: e.target.value }))
                }
                placeholder="รายละเอียดที่มาของรายจ่ายเพิ่มเติม..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            {/* หนี้สินผู้ร่วมเรียนรู้ */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <label className="block text-xs font-bold text-slate-800">
                หนี้สินของผู้ร่วมเรียนรู้ (จำนวนเงินรวม)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.learnerDebt}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      learnerDebt: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-14 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท
                </span>
              </div>
              <input
                type="text"
                value={form.learnerDebtDetail}
                onChange={(e) =>
                  setForm((p) => ({ ...p, learnerDebtDetail: e.target.value }))
                }
                placeholder="รายละเอียดที่มาของหนี้สินเพิ่มเติม (เช่น ธ.ก.ส., นอกระบบ)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            {/* เงินออม */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-800">
                  เงินออมของผู้ร่วมเรียนรู้
                </label>
                <div className="flex gap-3 text-xs">
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="radio"
                      checked={!form.learnerHasSavings}
                      onChange={() =>
                        setForm((p) => ({
                          ...p,
                          learnerHasSavings: false,
                          learnerSavingsAmount: 0,
                        }))
                      }
                      className="accent-[#0D5C63]"
                    />
                    ไม่มี
                  </label>
                  <label className="flex cursor-pointer items-center gap-1">
                    <input
                      type="radio"
                      checked={form.learnerHasSavings}
                      onChange={() =>
                        setForm((p) => ({ ...p, learnerHasSavings: true }))
                      }
                      className="accent-[#0D5C63]"
                    />
                    มีเงินออม
                  </label>
                </div>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  disabled={!form.learnerHasSavings}
                  value={form.learnerSavingsAmount}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      learnerSavingsAmount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-14 font-mono text-sm tabular-nums disabled:bg-slate-100 focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 1.13 การเงินรวมของครัวเรือน (ทุกคนในบ้าน) */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">
            1.13 รายได้-รายจ่าย และหนี้สินรวมของครัวเรือน (รวมทุกคนในบ้าน)
          </h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* รายได้รวมครัวเรือน */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-bold text-slate-800">
                  รายได้รวมครัวเรือน/เดือน
                </label>
                <span className="font-mono text-xs font-semibold text-[#0D5C63] tabular-nums">
                  ต่อปี: {(form.householdMonthlyIncome * 12).toLocaleString()} บ.
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.householdMonthlyIncome}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      householdMonthlyIncome: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท/เดือน
                </span>
              </div>
              <input
                type="text"
                value={form.householdIncomeSourceDetail}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    householdIncomeSourceDetail: e.target.value,
                  }))
                }
                placeholder="รายละเอียดที่มาของรายได้ครัวเรือนเพิ่มเติม..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            {/* รายจ่ายรวมครัวเรือน */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <label className="text-xs font-bold text-slate-800">
                  รายจ่ายรวมครัวเรือน/เดือน
                </label>
                <span className="font-mono text-xs font-semibold text-rose-700 tabular-nums">
                  ต่อปี: {(form.householdMonthlyExpense * 12).toLocaleString()} บ.
                </span>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.householdMonthlyExpense}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      householdMonthlyExpense: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-20 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท/เดือน
                </span>
              </div>
              <input
                type="text"
                value={form.householdExpenseDetail}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    householdExpenseDetail: e.target.value,
                  }))
                }
                placeholder="รายละเอียดที่มาของรายจ่ายครัวเรือนเพิ่มเติม..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>

            {/* หนี้สินรวมครัวเรือน */}
            <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5">
              <label className="block text-xs font-bold text-slate-800">
                หนี้สินรวมของครัวเรือน (จำนวนเงิน)
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  value={form.householdDebt}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      householdDebt: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 pr-14 font-mono text-sm tabular-nums focus:border-[#0D5C63] focus:outline-none"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500">
                  บาท
                </span>
              </div>
              <input
                type="text"
                value={form.householdDebtDetail}
                onChange={(e) =>
                  setForm((p) => ({ ...p, householdDebtDetail: e.target.value }))
                }
                placeholder="รายละเอียดที่มาของหนี้สินรวมครัวเรือนเพิ่มเติม..."
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* 1.14 ความช่วยเหลือที่ครอบครัวเคยได้รับในปี 2569 */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-sm font-bold text-slate-900">
              1.14 ความช่วยเหลือที่ครอบครัวเคยได้รับในปี 2569
            </label>
            <div className="flex gap-4 text-sm">
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={form.receivedAid2569}
                  onChange={() =>
                    setForm((p) => ({ ...p, receivedAid2569: true }))
                  }
                  className="accent-[#0D5C63]"
                />
                1.14.1 เคยได้รับ
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  checked={!form.receivedAid2569}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      receivedAid2569: false,
                      aidTypes: [],
                      aidOther: '',
                    }))
                  }
                  className="accent-[#0D5C63]"
                />
                1.14.2 ไม่เคยได้รับ
              </label>
            </div>
          </div>

          {form.receivedAid2569 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {AID_TYPES_2569.map((aid) => (
                <label
                  key={aid}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                    form.aidTypes.includes(aid)
                      ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.aidTypes.includes(aid)}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        aidTypes: toggleArrayItem(p.aidTypes, aid),
                      }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  {aid}
                </label>
              ))}
              <input
                type="text"
                value={form.aidOther}
                onChange={(e) =>
                  setForm((p) => ({ ...p, aidOther: e.target.value }))
                }
                placeholder="ความช่วยเหลืออื่นๆ (ระบุ)"
                className="col-span-2 sm:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-[#0D5C63] focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* 1.15 ในครัวเรือนของท่านมีภาระพึ่งพิงหรือไม่ */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <label className="block text-sm font-bold text-slate-900">
            1.15 ในครัวเรือนของท่านมีภาระพึ่งพิงหรือไม่ *
          </label>
          <div className="flex flex-wrap gap-6 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="hasDependents"
                checked={!form.hasDependents}
                onChange={() =>
                  setForm((p) => ({
                    ...p,
                    hasDependents: false,
                    dependentTypes: [],
                  }))
                }
                className="accent-[#0D5C63]"
              />
              <span>1.15.1 ไม่มี</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="hasDependents"
                checked={form.hasDependents}
                onChange={() => setForm((p) => ({ ...p, hasDependents: true }))}
                className="accent-[#0D5C63]"
              />
              <span>1.15.2 มี (สามารถเลือกได้มากกว่า 1 ข้อ)</span>
            </label>
          </div>

          {form.hasDependents && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 rounded-lg bg-slate-50 p-3.5">
              {DEPENDENT_BURDEN_OPTIONS.map((opt) => (
                <label
                  key={opt}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border bg-white px-3 py-2 text-xs ${
                    form.dependentTypes.includes(opt)
                      ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={form.dependentTypes.includes(opt)}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        dependentTypes: toggleArrayItem(p.dependentTypes, opt),
                      }))
                    }
                    className="accent-[#0D5C63]"
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </div>
          )}
        </div>

        {/* 1.16 ลักษณะที่อยู่อาศัย */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <label className="block text-sm font-bold text-slate-900">
            1.16 ลักษณะที่อยู่อาศัย *
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {HOUSING_TYPE_OPTIONS.map((opt, idx) => (
              <label
                key={opt}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs sm:text-sm ${
                  form.housingType === opt
                    ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <input
                  type="radio"
                  name="housingType"
                  checked={form.housingType === opt}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      housingType: opt,
                      housingTypeOther: opt === 'อื่น ๆ' ? p.housingTypeOther : '',
                    }))
                  }
                  className="accent-[#0D5C63]"
                />
                <span>
                  1.16.{idx + 1} {opt}
                </span>
              </label>
            ))}
          </div>
          {form.housingType === 'อื่น ๆ' && (
            <input
              type="text"
              value={form.housingTypeOther}
              onChange={(e) =>
                setForm((p) => ({ ...p, housingTypeOther: e.target.value }))
              }
              placeholder="โปรดระบุลักษณะที่อยู่อาศัย..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          )}
        </div>

        {/* 1.17 ลักษณะ/ประเภทผู้ร่วมเรียนรู้ (ผู้ตอบแบบสำรวจ) */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div>
            <label className="block text-sm font-bold text-slate-900">
              1.17 ลักษณะ/ประเภทผู้ร่วมเรียนรู้ (ผู้ตอบแบบสำรวจ) *
            </label>
            <p className="text-xs text-slate-500">
              ข้อมูลสำคัญสำหรับจำแนกประเภทผู้ร่วมเรียนรู้ตามเกณฑ์โครงการ
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {LEARNER_CHARACTERISTIC_OPTIONS.map((opt, idx) => {
              const isSelected = form.learnerCharacteristic === opt;
              return (
                <div key={opt} className={opt === 'ผู้พิการ' || opt.startsWith('เยาวชน') ? 'sm:col-span-2 lg:col-span-3' : ''}>
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs sm:text-sm ${
                      isSelected
                        ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="learnerCharacteristic"
                      checked={isSelected}
                      onChange={() =>
                        setForm((p) => ({
                          ...p,
                          learnerCharacteristic: opt,
                          learnerDisabilityType:
                            opt === 'ผู้พิการ' ? p.learnerDisabilityType : '',
                          learnerDisabilityOther:
                            opt === 'ผู้พิการ' ? p.learnerDisabilityOther : '',
                          learnerCharacteristicDetail:
                            opt === 'ผู้ด้อยโอกาสอื่น ๆ' ||
                            opt === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)'
                              ? p.learnerCharacteristicDetail
                              : '',
                        }))
                      }
                      className="mt-0.5 accent-[#0D5C63]"
                    />
                    <div>
                      <span>
                        1.17.{idx + 1} {opt}
                        {opt === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)'
                          ? ' โปรดระบุ'
                          : ''}
                      </span>
                      {opt === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)' && (
                        <p className="mt-0.5 text-[11px] font-normal text-slate-500">
                          (เช่น เยาวชนที่ออกจากระบบการศึกษากลางคัน หรือเยาวชนที่จบ ม.3 แล้วไม่ได้เรียนต่อ หรือพ่อแม่ วัยใส เป็นต้น)
                        </p>
                      )}
                    </div>
                  </label>

                  {opt === 'ผู้พิการ' && isSelected && (
                    <div className="mt-2 ml-6 rounded-lg border border-teal-200 bg-teal-50/50 p-3 space-y-2">
                      <p className="text-xs font-semibold text-slate-800">
                        ระบุประเภทความพิการ:
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {DISABILITY_TYPE_OPTIONS.map((dType) => (
                          <label
                            key={dType}
                            className="flex cursor-pointer items-center gap-2 text-xs text-slate-800"
                          >
                            <input
                              type="radio"
                              name="learnerDisabilityType"
                              checked={form.learnerDisabilityType === dType}
                              onChange={() =>
                                setForm((p) => ({
                                  ...p,
                                  learnerDisabilityType: dType,
                                }))
                              }
                              className="accent-[#0D5C63]"
                            />
                            <span>{dType}</span>
                          </label>
                        ))}
                      </div>
                      {form.learnerDisabilityType === 'อื่น ๆ' && (
                        <input
                          type="text"
                          value={form.learnerDisabilityOther}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              learnerDisabilityOther: e.target.value,
                            }))
                          }
                          placeholder="โปรดระบุประเภทความพิการเพิ่มเติม..."
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-[#0D5C63] focus:outline-none"
                        />
                      )}
                    </div>
                  )}

                  {(opt === 'ผู้ด้อยโอกาสอื่น ๆ' ||
                    opt === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)') &&
                    isSelected && (
                      <div className="mt-2 ml-6">
                        <input
                          type="text"
                          value={form.learnerCharacteristicDetail}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              learnerCharacteristicDetail: e.target.value,
                            }))
                          }
                          placeholder="โปรดระบุรายละเอียดเพิ่มเติม..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
                        />
                      </div>
                    )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: ความเปราะบาง (เลือกได้ 3 ข้อ) และระดับความพร้อม */}
      <section className="rounded-xl border border-orange-300 bg-white p-6 space-y-5 shadow-xs">
        <div className="-mx-6 -mt-6 flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-orange-300 bg-[#FCDFD2] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-orange-950">
              ส่วนที่ 2: ลักษณะความเปราะบาง (เลือกได้สูงสุด 3 ข้อ) และระดับความพร้อม
            </h2>
            <p className="text-xs font-medium text-orange-950/85">
              เลือกแล้ว {form.vulnerabilities.length} / 3 ข้อ
              {form.vulnerabilities.length === 0 ? ' (กรุณาเลือกอย่างน้อย 1 ข้อ)' : ''}
            </p>
          </div>
          {vulnLimitNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600">
              <AlertCircle className="h-4 w-4" />
              เลือกความเปราะบางได้สูงสุด 3 ข้อเท่านั้น (กรุณายกเลิกข้อเดิมก่อน)
            </span>
          )}
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold text-slate-800">
            2.1 ลักษณะความเปราะบางและการด้อยโอกาส (เลือกได้สูงสุด 3 ข้อ)
          </label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {VULNERABILITY_OPTIONS.map((opt) => {
            const selected = form.vulnerabilities.includes(opt);
            const disabled = !selected && form.vulnerabilities.length >= 3;
            return (
              <label
                key={opt}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors ${
                  selected
                    ? 'border-orange-400 bg-[#FFE9DC] font-semibold text-orange-950'
                    : disabled
                      ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                      : 'border-slate-200 text-slate-700 hover:bg-[#FFF8F4]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => handleVulnerabilityToggle(opt)}
                  className="accent-orange-700"
                />
                <span>{opt}</span>
              </label>
            );
          })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 border-t border-slate-100 pt-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <label className="block text-xs font-bold text-slate-800">
              2.2 ระดับความพร้อมของผู้ร่วมเรียนรู้ *
            </label>
            <div className="mt-2 grid grid-cols-3 gap-2.5">
              {READINESS_LEVELS.map((lvl) => {
                const active = form.readinessLevel === lvl;
                const activeCls =
                  lvl === 'ไม่พร้อม'
                    ? 'border-rose-400 bg-[#FFE4EA] text-rose-950'
                    : lvl === 'พร้อม'
                      ? 'border-amber-400 bg-[#FFE8B8] text-amber-950'
                      : 'border-emerald-400 bg-[#D6F5E6] text-emerald-950';
                return (
                  <label
                    key={lvl}
                    className={`flex cursor-pointer items-center justify-center rounded-lg border py-2.5 text-sm font-bold transition-colors ${
                      active
                        ? activeCls
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="readinessLevel"
                      checked={active}
                      onChange={() =>
                        setForm((p) => ({
                          ...p,
                          readinessLevel: lvl as ReadinessLevel,
                        }))
                      }
                      className="sr-only"
                    />
                    {lvl}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-7">
            <label className="block text-xs font-bold text-slate-800">
              2.3 อธิบายบริบทความเปราะบาง (แสดงในรายงาน One Plan)
            </label>
            <textarea
              rows={3}
              value={form.vulnerabilityNarrative}
              onChange={(e) =>
                setForm((p) => ({ ...p, vulnerabilityNarrative: e.target.value }))
              }
              placeholder="อธิบายภาพรวมบริบทความเปราะบางของครอบครัว เช่น กลุ่มเปราะบางรายได้น้อย มีภาระดูแลผู้ป่วย..."
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Section 3: สถานการณ์ครัวเรือน 7 ด้าน (ตาราง One Plan - Pastel Mint & Amber Missing Highlight) */}
      <section className="rounded-xl border border-emerald-300 bg-white p-6 space-y-4 shadow-xs">
        <div className="-mx-6 -mt-6 flex flex-wrap items-center justify-between gap-3 rounded-t-xl border-b border-emerald-300 bg-[#D0F0DF] px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-emerald-950">
              ส่วนที่ 3: สถานการณ์ครัวเรือน 7 ด้าน (ตาราง One Plan)
            </h2>
            <p className="text-xs font-medium text-emerald-950/85">
              บันทึกสถานการณ์ปัจจุบันและความต้องการ/สิ่งที่ต้องพัฒนาทั้ง 7 ด้าน (ช่องสีครีมอ่อน = ยังไม่ได้กรอกข้อมูล)
            </p>
          </div>

          <button
            type="button"
            onClick={handlePrefillOnePlanFromSurvey}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-400 bg-[#B6EBDC] px-3 py-1.5 text-xs font-bold text-teal-950 hover:bg-[#9CE2CE] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-teal-900" />
            ดึงข้อมูลการเงิน/อาชีพ/บุตร เติมลงช่องว่างอัตโนมัติ
          </button>
        </div>

        <div className="overflow-x-auto rounded-lg border border-emerald-300">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[#BEE8D2] text-xs font-bold text-emerald-950">
              <tr>
                <th className="w-[18%] border-b border-r border-emerald-200 px-3 py-2.5">
                  ประเด็น (7 ด้าน)
                </th>
                <th className="w-[39%] border-b border-r border-emerald-200 px-3 py-2.5">
                  สถานการณ์ปัจจุบัน
                </th>
                <th className="w-[43%] border-b border-emerald-200 px-3 py-2.5">
                  ความต้องการ / สิ่งที่ต้องพัฒนา และภาคีที่ร่วมแก้ปัญหา (ไม่บังคับ)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ONE_PLAN_ASPECT_META.map((aspect) => {
                const item = form.onePlan[aspect.key];
                const aspectPartners = item.partners || [];
                const isPickerOpen = openAspectPartnerKey === aspect.key;
                const isAspectEmpty =
                  !item.currentSituation.trim() && !item.developmentNeed.trim();
                return (
                  <tr
                    key={aspect.key}
                    className={`align-top ${isAspectEmpty ? 'bg-[#FFFBF2]' : 'bg-white'}`}
                  >
                    <td className="border-r border-slate-200 bg-[#F4FBF8] px-3 py-3 text-xs font-bold text-slate-900 sm:text-sm">
                      <div>
                        {aspect.number}. {aspect.label}
                      </div>
                      {isAspectEmpty && (
                        <span className="mt-1 inline-block rounded border border-amber-200 bg-[#FFF1D2] px-1.5 py-0.5 text-[10px] font-semibold text-amber-950">
                          ยังไม่กรอกด้านนี้
                        </span>
                      )}
                    </td>
                    <td className="border-r border-slate-200 p-2">
                      <textarea
                        rows={3}
                        value={item.currentSituation}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            onePlan: {
                              ...p.onePlan,
                              [aspect.key]: {
                                ...p.onePlan[aspect.key],
                                currentSituation: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder={`สถานการณ์ด้าน${aspect.label}ในปัจจุบัน...`}
                        className={`w-full rounded-md border px-2.5 py-1.5 text-xs sm:text-sm focus:border-teal-600 focus:outline-none ${
                          !item.currentSituation.trim()
                            ? 'border-amber-200 bg-[#FFF9EC]'
                            : 'border-slate-200 bg-white'
                        }`}
                      />
                    </td>
                    <td className="p-2 space-y-2">
                      <textarea
                        rows={2}
                        value={item.developmentNeed}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            onePlan: {
                              ...p.onePlan,
                              [aspect.key]: {
                                ...p.onePlan[aspect.key],
                                developmentNeed: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder={`ความต้องการ/สิ่งที่ต้องพัฒนาด้าน${aspect.label}...`}
                        className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
                      />

                      {/* ภาคีที่เข้ามามีส่วนเกี่ยวข้องรายด้าน (ไม่บังคับ) */}
                      <div className="space-y-1.5 rounded-md border border-slate-100 bg-slate-50/70 p-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-700">
                            ภาคีด้านนี้{aspectPartners.length > 0 ? ` (${aspectPartners.length})` : ' (ไม่บังคับ)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setAspectCustomPartnerInput('');
                              setOpenAspectPartnerKey((prev) =>
                                prev === aspect.key ? null : aspect.key
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#0D5C63]/40 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                            {isPickerOpen ? 'ปิดตัวเลือกภาคี' : 'เลือก/เพิ่มภาคีด้านนี้'}
                          </button>
                        </div>

                        {aspectPartners.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {aspectPartners.map((partner) => (
                              <button
                                key={partner}
                                type="button"
                                onClick={() => toggleAspectPartner(aspect.key, partner)}
                                title="คลิกเพื่อลบภาคีนี้"
                                className="inline-flex items-center gap-1 rounded border border-[#0D5C63]/40 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#0D5C63] hover:bg-teal-100 cursor-pointer"
                              >
                                <span>{partner}</span>
                                <X className="h-3 w-3" />
                              </button>
                            ))}
                          </div>
                        )}

                        {isPickerOpen && (
                          <div className="mt-1.5 space-y-2 rounded-md border border-slate-200 bg-white p-2.5">
                            <div className="grid max-h-44 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                              {allPartnerOptions.map((agency) => {
                                const checked = aspectPartners.includes(agency);
                                return (
                                  <label
                                    key={agency}
                                    className={`flex cursor-pointer items-start gap-1.5 rounded border px-2 py-1 text-[11px] ${
                                      checked
                                        ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={() => toggleAspectPartner(aspect.key, agency)}
                                      className="mt-0.5 accent-[#0D5C63]"
                                    />
                                    <span>{agency}</span>
                                  </label>
                                );
                              })}
                            </div>

                            <div className="flex gap-1.5 border-t border-slate-100 pt-2">
                              <input
                                type="text"
                                value={aspectCustomPartnerInput}
                                onChange={(e) => setAspectCustomPartnerInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleAddCustomAspectPartner(aspect.key);
                                  }
                                }}
                                placeholder="พิมพ์เพิ่มชื่อภาคีเฉพาะด้านนี้..."
                                className="flex-1 rounded border border-slate-300 px-2.5 py-1 text-xs focus:border-[#0D5C63] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddCustomAspectPartner(aspect.key)}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#0D5C63] bg-white px-2.5 py-1 text-xs font-semibold text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                เพิ่ม
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 4: อาชีพที่สนใจ / พี่เลี้ยง / ภาคี */}
      <section className="rounded-xl border border-sky-300 bg-white p-6 space-y-5 shadow-xs">
        <div className="-mx-6 -mt-6 rounded-t-xl border-b border-sky-300 bg-[#D6E8FC] px-6 py-4">
          <h2 className="text-base font-bold text-sky-950">
            ส่วนที่ 4: อาชีพที่สนใจ ความต้องการพัฒนา พี่เลี้ยง และภาคีเครือข่าย
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="space-y-3">
            <label className="block text-xs font-bold text-slate-800">
              4.1 ประเภทอาชีพที่สนใจพัฒนา / ต่อยอด
            </label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {OCCUPATION_CATEGORIES.map((cat) => (
                <label
                  key={cat}
                  className={`flex cursor-pointer items-center justify-center rounded-lg border py-2 text-xs font-medium ${
                    form.interestedOccupationCategory === cat
                      ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                      : 'border-slate-200 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="interestedOccupationCategory"
                    checked={form.interestedOccupationCategory === cat}
                    onChange={() =>
                      setForm((p) => ({
                        ...p,
                        interestedOccupationCategory: cat,
                      }))
                    }
                    className="sr-only"
                  />
                  {cat}
                </label>
              ))}
            </div>
            <input
              type="text"
              value={form.interestedOccupationDetail}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  interestedOccupationDetail: e.target.value,
                }))
              }
              placeholder="ระบุรายละเอียดอาชีพที่สนใจ เช่น ช่างเชื่อม ทำขนมไทย ขายอาหารตามสั่ง"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-800">
              4.2 ความต้องการพัฒนาเพิ่มเติมด้านอาชีพ (เลือกได้หลายข้อ)
            </label>
            {CAREER_NEED_OPTIONS.map((need) => (
              <label
                key={need}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                  form.careerDevelopmentNeeds.includes(need)
                    ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                <input
                  type="checkbox"
                  checked={form.careerDevelopmentNeeds.includes(need)}
                  onChange={() =>
                    setForm((p) => ({
                      ...p,
                      careerDevelopmentNeeds: toggleArrayItem(
                        p.careerDevelopmentNeeds,
                        need
                      ),
                    }))
                  }
                  className="accent-[#0D5C63]"
                />
                {need}
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-5 border-t border-slate-100 pt-4">
          <div>
            <label className="block text-xs font-bold text-slate-800">
              4.3 พี่เลี้ยงผู้ร่วมเรียนรู้
            </label>
            <input
              type="text"
              value={form.mentorName}
              onChange={(e) =>
                setForm((p) => ({ ...p, mentorName: e.target.value }))
              }
              placeholder="ระบุชื่อพี่เลี้ยงที่ดูแลเคสนี้"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-800">
                  4.4 ภาคีหน่วยงาน / หน่วยงานด้านสงเคราะห์และพัฒนาสังคมของไทย (เลือกได้หลายหน่วยงาน)
                </label>
                <p className="text-[11px] text-slate-500">
                  เลือกจากรายการหน่วยงานด้านสงเคราะห์ของไทย หรือพิมพ์เพิ่มชื่อภาคีเฉพาะพื้นที่ได้เอง
                </p>
              </div>
              {selectedPartners.length > 0 && (
                <span className="text-xs font-semibold text-[#0D5C63]">
                  เลือกแล้ว {selectedPartners.length} หน่วยงาน
                </span>
              )}
            </div>

            {selectedPartners.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedPartners.map((partner) => (
                  <button
                    key={partner}
                    type="button"
                    onClick={() => togglePartnerAgency(partner)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D5C63] bg-teal-50 px-2.5 py-1 text-xs font-semibold text-[#0D5C63] hover:bg-teal-100 cursor-pointer"
                  >
                    <span>{partner}</span>
                    <X className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {allPartnerOptions.map((agency) => {
                const checked = selectedPartners.includes(agency);
                return (
                  <label
                    key={agency}
                    className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-xs transition-colors ${
                      checked
                        ? 'border-[#0D5C63] bg-teal-50 font-semibold text-[#0D5C63]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePartnerAgency(agency)}
                      className="mt-0.5 accent-[#0D5C63]"
                    />
                    <span>{agency}</span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <input
                type="text"
                value={customPartnerInput}
                onChange={(e) => setCustomPartnerInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomPartner();
                  }
                }}
                placeholder="เพิ่มภาคีหน่วยงานอื่นๆ ที่กรอกเอง เช่น โรงเรียนในพื้นที่, กองทุนแม่ของแผ่นดิน, วัด/มัสยิด..."
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddCustomPartner}
                className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#0D5C63] bg-white px-4 py-2 text-xs font-semibold text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                เพิ่มภาคี
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-800">
              4.5 ชื่อผู้ลงพื้นที่สำรวจ
            </label>
            <input
              type="text"
              value={form.surveyedBy}
              onChange={(e) =>
                setForm((p) => ({ ...p, surveyedBy: e.target.value }))
              }
              placeholder="ระบุชื่อเจ้าหน้าที่ผู้สำรวจ"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none md:max-w-md"
            />
          </div>
        </div>
      </section>

      {/* ส่วนที่ 5: แผนอาชีพ / แผนพัฒนาธุรกิจ (รายบุคคล / รายครัวเรือน - Pastel Lavender) */}
      <section className="rounded-xl border border-violet-300 bg-white p-5 sm:p-6 shadow-xs">
        <div className="-mx-5 -mt-5 sm:-mx-6 sm:-mt-6 rounded-t-xl border-b border-violet-300 bg-[#E3D8FD] px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-violet-950">
            ส่วนที่ 5: แผนอาชีพและแผนพัฒนาธุรกิจ (รายบุคคล / รายครัวเรือน)
          </h2>
          <p className="mt-0.5 text-xs font-medium text-violet-950/85">
            บันทึกกลุ่มอาชีพที่ต้องการ ทุน/ทรัพยากรที่มีอยู่เดิม และความต้องการพัฒนาอาชีพ (สามารถข้ามหรือมาจัดทำ/วิเคราะห์เพิ่มเติมภายหลังที่เมนู "แผนพัฒนาอาชีพ" ได้)
          </p>
        </div>
        <div className="mt-5">
          <CareerPlanEditor
            value={form.careerPlan}
            onChange={(nextPlan) =>
              setForm((prev) => ({ ...prev, careerPlan: nextPlan }))
            }
            compact
          />
        </div>
      </section>

      {/* Bottom Pastel Save Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-gradient-to-r from-[#C8EBE2] via-[#D3E3FB] to-[#E3D9FC] p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-teal-800" />
          <span>
            ระบบบันทึกร่างอัตโนมัติลงเครื่องตลอดเวลา (รองรับออฟไลน์) · กด "บันทึกข้อมูลแบบสำรวจ" เมื่อกรอกครบถ้วน
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleManualDraftClick}
            className="whitespace-nowrap inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FBE0A3] px-4 py-2 text-sm font-semibold text-amber-950 hover:bg-[#F8D382] cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4 text-amber-800" />
            บันทึกร่างไว้ก่อน
          </button>
          <button
            type="button"
            onClick={handleDiscardClick}
            className="whitespace-nowrap rounded-lg border border-rose-300 bg-[#FAD4DD] px-4 py-2 text-sm font-semibold text-rose-950 hover:bg-[#F6BECB] cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="whitespace-nowrap inline-flex items-center gap-2 rounded-lg border border-teal-400 bg-[#A9E4D5] px-5 py-2 text-sm font-bold text-teal-950 hover:bg-[#90DAC7] cursor-pointer"
          >
            <Save className="h-4 w-4 text-teal-900" />
            บันทึกข้อมูลแบบสำรวจ
          </button>
        </div>
      </div>
    </form>
  );
};

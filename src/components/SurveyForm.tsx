import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Baby,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  HeartHandshake,
  Home,
  LayoutGrid,
  Link2,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlink,
  Upload,
  UserCheck,
  Users,
  Wallet,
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
  StaffDirectory,
  SurveyRecord,
  TARGET_GROUP_LABELS,
  TARGET_GROUP_SHORT_LABELS,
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
import { processLearnerJpgUpload } from '../utils/imageUpload';
import { CareerPlanEditor } from './CareerPlanEditor';

const CUSTOM_PARTNER_STORAGE_KEY = 'oneplan_custom_partner_agencies';

export type FormSectionTabId =
  | 'general'
  | 'address'
  | 'children'
  | 'finance'
  | 'vulnerability'
  | 'oneplan'
  | 'support'
  | 'careerplan';

const FORM_TABS: Array<{
  id: FormSectionTabId;
  shortLabel: string;
  title: string;
}> = [
  { id: 'general', shortLabel: '1. ข้อมูลทั่วไป', title: 'พื้นที่ กลุ่มเป้าหมาย และข้อมูลทั่วไป' },
  { id: 'address', shortLabel: '2. ที่อยู่และติดต่อ', title: 'ที่อยู่ปัจจุบันและผู้ติดต่อฉุกเฉิน' },
  { id: 'children', shortLabel: '3. บุตรและพึ่งพิง', title: 'ข้อมูลบุตรรายบุคคลและภาระพึ่งพิง' },
  { id: 'finance', shortLabel: '4. อาชีพและการเงิน', title: 'อาชีพ รายได้ หนี้สิน และความช่วยเหลือ' },
  { id: 'vulnerability', shortLabel: '5. ความเปราะบาง', title: 'ลักษณะความเปราะบางและระดับความพร้อม' },
  { id: 'oneplan', shortLabel: '6. One Plan 7 ด้าน', title: 'สถานการณ์ครัวเรือน 7 ด้าน (One Plan)' },
  { id: 'support', shortLabel: '7. พี่เลี้ยงและผู้สำรวจ', title: 'อาชีพที่สนใจ พี่เลี้ยง และผู้ลงพื้นที่สำรวจ' },
  { id: 'careerplan', shortLabel: '8. แผนพัฒนาอาชีพ', title: 'แผนอาชีพและแผนพัฒนาธุรกิจรายบุคคล' },
];

function stripThaiAdminPrefix(name: string): string {
  return name
    .trim()
    .replace(/^(จังหวัด|จ\.|อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง)\s*/g, '')
    .trim();
}

interface SurveyFormProps {
  initialRecord: SurveyRecord;
  allRecords: SurveyRecord[];
  staffDirectory: StaffDirectory;
  onUpdateStaffDirectory: (
    updater: (prev: StaffDirectory) => StaffDirectory
  ) => Promise<void> | void;
  isEditing: boolean;
  initialSectionTab?: FormSectionTabId;
  canOpenExternalReports?: boolean;
  restoredFromDraftAt?: string | null;
  onAutoSaveDraft: (record: SurveyRecord) => string;
  onManualSaveDraft: (record: SurveyRecord) => string;
  onPauseAndBack: (record: SurveyRecord, hasChanges: boolean) => void;
  onDiscardDraft: (recordId: string, hasChanges: boolean) => void;
  onOpenOnePlanView?: (record: SurveyRecord, hasChanges: boolean) => void;
  onOpenCareerPlanView?: (record: SurveyRecord, hasChanges: boolean) => void;
  onOpenHouseholdView?: (record: SurveyRecord, hasChanges: boolean) => void;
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
  staffDirectory,
  onUpdateStaffDirectory,
  isEditing,
  initialSectionTab = 'general',
  canOpenExternalReports = false,
  restoredFromDraftAt,
  onAutoSaveDraft,
  onManualSaveDraft,
  onPauseAndBack,
  onDiscardDraft,
  onOpenOnePlanView,
  onOpenCareerPlanView,
  onOpenHouseholdView,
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
      photoDataUrl: initialRecord.photoDataUrl || '',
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

  const [activeTab, setActiveTab] = useState<FormSectionTabId>(initialSectionTab);
  const [showAllSections, setShowAllSections] = useState(false);

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string>('');
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const [partnerSearchQuery, setPartnerSearchQuery] = useState('');
  const [vulnLimitNotice, setVulnLimitNotice] = useState(false);
  const [newMentorInput, setNewMentorInput] = useState('');
  const [showMentorManage, setShowMentorManage] = useState(false);
  const [newSurveyorInput, setNewSurveyorInput] = useState('');
  const [showSurveyorManage, setShowSurveyorManage] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(
    restoredFromDraftAt || null
  );
  const [manualDraftToast, setManualDraftToast] = useState(false);
  const [validationAlert, setValidationAlert] = useState<string>('');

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

  // อัปโหลดรูปถ่ายผู้ร่วมเรียนรู้ (เฉพาะไฟล์ JPG)
  const handlePhotoFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoError('');
    setPhotoUploading(true);
    try {
      const dataUrl = await processLearnerJpgUpload(file);
      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch (err) {
      setPhotoError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถอัปโหลดรูปภาพ JPG ได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    setPhotoError('');
    setForm((prev) => ({ ...prev, photoDataUrl: '' }));
  };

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
  const [openAspectPartnerKey, setOpenAspectPartnerKey] =
    useState<OnePlanAspectKey | null>(null);
  const [aspectCustomPartnerInput, setAspectCustomPartnerInput] = useState('');

  // รายชื่อพี่เลี้ยงแยกตามพื้นที่ดำเนินงาน + รายชื่อผู้ลงพื้นที่สำรวจ
  const savedMentorsForUnit = useMemo(
    () => staffDirectory.mentorsByUnit[form.operationalUnit] || [],
    [staffDirectory, form.operationalUnit]
  );

  const mentorOptionsForUnit = useMemo(() => {
    const seen = new Set<string>(savedMentorsForUnit);
    allRecords.forEach((r) => {
      if (r.deleted || r.operationalUnit !== form.operationalUnit) return;
      const name = (r.mentorName || '').trim();
      if (name) seen.add(name);
    });
    return Array.from(seen).sort((a, b) => a.localeCompare(b, 'th'));
  }, [savedMentorsForUnit, allRecords, form.operationalUnit]);

  const savedSurveyors = useMemo(
    () => staffDirectory.surveyors || [],
    [staffDirectory]
  );

  const surveyorOptions = useMemo(() => {
    const seen = new Set<string>(savedSurveyors);
    allRecords.forEach((r) => {
      if (r.deleted) return;
      const name = (r.surveyedBy || '').trim();
      if (name) seen.add(name);
    });
    return Array.from(seen).sort((a, b) => a.localeCompare(b, 'th'));
  }, [savedSurveyors, allRecords]);

  const handleSaveMentorName = (rawName: string) => {
    const name = rawName.trim().slice(0, 150);
    if (!name) return;
    const unit = form.operationalUnit;
    void onUpdateStaffDirectory((prev) => ({
      ...prev,
      mentorsByUnit: {
        ...prev.mentorsByUnit,
        [unit]: prev.mentorsByUnit[unit]?.includes(name)
          ? prev.mentorsByUnit[unit]
          : [...(prev.mentorsByUnit[unit] || []), name],
      },
    }));
    setForm((p) => ({ ...p, mentorName: name }));
    setNewMentorInput('');
  };

  const handleRemoveSavedMentor = (name: string) => {
    const unit = form.operationalUnit;
    void onUpdateStaffDirectory((prev) => ({
      ...prev,
      mentorsByUnit: {
        ...prev.mentorsByUnit,
        [unit]: (prev.mentorsByUnit[unit] || []).filter((n) => n !== name),
      },
    }));
  };

  const handleSaveSurveyorName = (rawName: string) => {
    const name = rawName.trim().slice(0, 150);
    if (!name) return;
    void onUpdateStaffDirectory((prev) => ({
      ...prev,
      surveyors: prev.surveyors.includes(name)
        ? prev.surveyors
        : [...prev.surveyors, name],
    }));
    setForm((p) => ({ ...p, surveyedBy: name }));
    setNewSurveyorInput('');
  };

  const handleRemoveSavedSurveyor = (name: string) => {
    void onUpdateStaffDirectory((prev) => ({
      ...prev,
      surveyors: prev.surveyors.filter((n) => n !== name),
    }));
  };

  const allPartnerOptions = useMemo(() => {
    const aspectPartners = ONE_PLAN_ASPECT_META.flatMap(
      (m) => form.onePlan[m.key].partners || []
    );
    const legacyPartners = (form.partnerAgency || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = [
      ...THAI_WELFARE_AGENCIES,
      ...customPartners,
      ...legacyPartners,
      ...aspectPartners,
    ];
    const seen = new Set<string>();
    return merged.filter((item) => {
      const trimmed = item.trim();
      if (!trimmed || seen.has(trimmed)) return false;
      seen.add(trimmed);
      return true;
    });
  }, [customPartners, form.partnerAgency, form.onePlan]);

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
    if (!form.fullName.trim()) {
      setValidationAlert('กรุณากรอกชื่อ-สกุล (ภาษาไทย) ในหมวด "1. ข้อมูลทั่วไป" ก่อนบันทึก');
      setActiveTab('general');
      setShowAllSections(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setValidationAlert('');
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

  const onePlanFilledCount = useMemo(
    () =>
      ONE_PLAN_ASPECT_META.filter(
        (m) =>
          form.onePlan[m.key].currentSituation.trim() !== '' ||
          form.onePlan[m.key].developmentNeed.trim() !== ''
      ).length,
    [form.onePlan]
  );

  const sectionStatusMap = useMemo<Record<FormSectionTabId, boolean>>(() => {
    const cp = normalizeCareerPlan(form.careerPlan);
    const hasCareerPlan =
      cp.desiredOccupations.length > 0 ||
      cp.existingCapitals.length > 0 ||
      cp.developmentNeeds.length > 0 ||
      cp.businessGoalSummary.trim() !== '';

    return {
      general: Boolean(form.fullName.trim() && form.age !== ''),
      address: Boolean(form.address.subDistrict && form.phone.trim()),
      children: !form.hasChildren || form.children.length > 0,
      finance: Boolean(
        !form.hasMainOccupation || form.mainOccupation.trim() !== ''
      ),
      vulnerability: form.vulnerabilities.length > 0,
      oneplan: onePlanFilledCount === 7,
      support: Boolean(form.mentorName.trim() && form.surveyedBy.trim()),
      careerplan: hasCareerPlan,
    };
  }, [form, onePlanFilledCount]);

  const completedTabsCount = useMemo(
    () => Object.values(sectionStatusMap).filter(Boolean).length,
    [sectionStatusMap]
  );

  const displayPrefix =
    form.titlePrefix === 'อื่นๆ' ? form.customTitlePrefix : form.titlePrefix;

  const learnerCharacteristicDisplay = useMemo(() => {
    if (!form.learnerCharacteristic) return 'ยังไม่ระบุประเภท';
    if (form.learnerCharacteristic === 'ผู้พิการ' && form.learnerDisabilityType) {
      const sub =
        form.learnerDisabilityType === 'อื่น ๆ' && form.learnerDisabilityOther
          ? form.learnerDisabilityOther
          : form.learnerDisabilityType;
      return `ผู้พิการ (${sub})`;
    }
    if (form.learnerCharacteristicDetail) {
      return `${form.learnerCharacteristic} (${form.learnerCharacteristicDetail})`;
    }
    return form.learnerCharacteristic;
  }, [
    form.learnerCharacteristic,
    form.learnerDisabilityType,
    form.learnerDisabilityOther,
    form.learnerCharacteristicDetail,
  ]);

  const normalizedCareerPlan = useMemo(
    () => normalizeCareerPlan(form.careerPlan),
    [form.careerPlan]
  );

  const careerPlanItemCount =
    normalizedCareerPlan.desiredOccupations.length +
    normalizedCareerPlan.existingCapitals.length +
    normalizedCareerPlan.developmentNeeds.length;

  const activeTabIndex = FORM_TABS.findIndex((t) => t.id === activeTab);

  const renderSection = (tabId: FormSectionTabId): boolean =>
    showAllSections || activeTab === tabId;

  const selectedPartnerRecord = useMemo(
    () => allRecords.find((r) => !r.deleted && r.id === form.linkedLearnerId),
    [allRecords, form.linkedLearnerId]
  );

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4 rounded-3xl bg-gradient-to-br from-[#F1F6FF] via-[#F7FAFF] to-[#FFF5F4] p-3 sm:p-5 pb-12"
    >
      {/* Hidden JPG File Picker */}
      <input
        ref={photoInputRef}
        type="file"
        accept=".jpg,.jpeg,image/jpeg"
        onChange={handlePhotoFileSelected}
        className="hidden"
      />

      {/* Top Vibrant Blue-Cyan Gradient Banner Card (Matched to Template) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#3C7AF5] via-[#4EA6F9] to-[#74DFDD] p-4 sm:p-5 text-white shadow-md">
        {/* Subtle geometric highlight overlays */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rotate-45 rounded-3xl bg-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/3 -bottom-16 h-40 w-40 rotate-12 rounded-3xl bg-white/10"
        />

        {/* Top Bar Inside Banner: Back + Form Mode + Action Buttons */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/25 pb-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleBackClick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs sm:text-sm font-bold text-[#1E3A8A] shadow-xs hover:bg-white cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
              กลับ
            </button>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-white leading-tight">
                {isEditing
                  ? `แก้ไขแบบสำรวจ: ${form.fullName || 'ยังไม่ได้ระบุชื่อ'}`
                  : 'บันทึกแบบสำรวจผู้ร่วมเรียนรู้และ One Plan'}
              </h1>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-[11px] font-medium text-white/90">
                <span>พื้นที่อำเภอสะเดา จังหวัดสงขลา</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formattedDraftTime
                    ? `บันทึกร่างอัตโนมัติเมื่อ ${formattedDraftTime} น.`
                    : 'ระบบบันทึกร่างอัตโนมัติขณะกรอก'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {manualDraftToast && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-white shadow-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                บันทึกร่างแล้ว
              </span>
            )}
            <button
              type="button"
              onClick={handleManualDraftClick}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-xs sm:text-sm font-bold text-amber-950 shadow-xs hover:bg-[#FDE68A] cursor-pointer"
            >
              <FileCheck2 className="h-4 w-4 text-amber-800" />
              บันทึกร่าง
            </button>
            <button
              type="button"
              onClick={handleDiscardClick}
              className="rounded-lg bg-white/20 border border-white/40 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/30 cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-1.5 text-xs sm:text-sm font-bold text-[#0F4C81] shadow-sm hover:bg-sky-50 cursor-pointer"
            >
              <Save className="h-4 w-4 text-[#2563EB]" />
              บันทึกข้อมูลแบบสำรวจ
            </button>
          </div>
        </div>

        {/* Main Banner Profile Row: Left Dashed JPG Upload + Center Summary + Right 7 White Mini-Cards */}
        <div className="relative z-10 mt-3.5 flex flex-col gap-3 xl:flex-row xl:items-stretch">
          {/* Left: Square Dashed JPG Photo Upload Box */}
          <div className="flex items-center gap-3 xl:block shrink-0">
            <div className="h-32 w-32 sm:h-36 sm:w-36 rounded-2xl bg-white/95 p-1.5 shadow-sm">
              <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#6BA6F8] bg-slate-50/70">
                {form.photoDataUrl ? (
                  <>
                    <img
                      src={form.photoDataUrl}
                      alt={`ภาพถ่ายผู้ร่วมเรียนรู้ ${form.fullName || ''}`}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-1 bottom-1 flex items-center justify-center gap-1 rounded-lg bg-slate-950/70 px-1.5 py-1 backdrop-blur-xs">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        disabled={photoUploading}
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/20 cursor-pointer"
                      >
                        <Upload className="h-3 w-3" />
                        เปลี่ยน
                      </button>
                      <span className="text-white/40">|</span>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                        title="ลบรูปถ่าย"
                      >
                        <Trash2 className="h-3 w-3" />
                        ลบ
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoUploading}
                    className="flex h-full w-full flex-col items-center justify-center gap-1.5 p-2 text-center text-slate-500 hover:bg-sky-50/80 transition-colors cursor-pointer"
                  >
                    <div className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-slate-200/80 text-slate-500">
                      <Camera className="h-6 w-6" />
                      <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#3B82F6] text-[11px] font-bold text-white shadow-xs">
                        +
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 leading-tight">
                      {photoUploading ? 'กำลังประมวลผล...' : 'อัปโหลดรูปถ่าย'}
                    </span>
                    <span className="text-[10px] font-semibold text-[#2563EB]">
                      ไฟล์ .JPG เท่านั้น
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Center-Left: Respondent Identity Summary Card */}
          <div className="flex min-w-[220px] flex-1 flex-col justify-between gap-2">
            <div className="rounded-xl bg-white/25 px-3.5 py-2 backdrop-blur-xs border border-white/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="truncate text-sm sm:text-base font-bold text-white">
                  {displayPrefix} {form.fullName.trim() || 'ผู้ร่วมเรียนรู้ (ยังไม่ได้ระบุชื่อ-สกุล)'}
                </p>
                <span className="text-[11px] font-bold text-white/95">
                  กลุ่ม{form.readinessLevel}
                </span>
              </div>
            </div>

            <div className="flex-1 rounded-xl bg-white/20 px-3.5 py-2.5 backdrop-blur-xs border border-white/30 flex flex-col justify-center space-y-1.5 text-xs text-white">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span className="font-semibold">
                  {form.operationalUnit}
                  {form.address.moo ? ` ม.${form.address.moo}` : ''}
                </span>
                <span className="tabular-nums text-white/95">
                  อายุ {form.age !== '' ? `${form.age} ปี` : '-'} · {form.gender} · โทร{' '}
                  {form.phone || '-'}
                </span>
              </div>
              <div className="h-px bg-white/25" />
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                <span className="font-semibold text-white">
                  ประเภท: {learnerCharacteristicDisplay}
                </span>
                <span className="text-[11px] text-white/90">
                  {TARGET_GROUP_SHORT_LABELS[form.targetGroup]}
                </span>
              </div>
            </div>
          </div>

          {/* Right: 4 White Quick-Navigation Cards for This Person */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:flex-[1.35]">
            <button
              type="button"
              onClick={() => {
                setShowAllSections(false);
                setActiveTab('general');
              }}
              title="ดูและแก้ไขข้อมูลผู้ร่วมเรียนรู้"
              className={`flex flex-col items-center justify-between rounded-xl bg-white/95 p-3 text-center shadow-xs transition-all hover:bg-white hover:-translate-y-0.5 cursor-pointer border ${
                !showAllSections && activeTab === 'general'
                  ? 'border-[#1D4ED8] ring-2 ring-white/80'
                  : 'border-white/80'
              }`}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#2563EB]">
                <UserCheck className="h-4 w-4" />
              </div>
              <div className="mt-2 w-full">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  ข้อมูลผู้ร่วมเรียนรู้
                </p>
                <p className="mt-1 text-[11px] font-semibold text-emerald-700 tabular-nums">
                  {completedTabsCount}/8 หมวด ✓
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (canOpenExternalReports && onOpenOnePlanView) {
                  didSubmitOrDiscardRef.current = true;
                  onOpenOnePlanView(formRef.current, hasChangesRef.current);
                  return;
                }
                setShowAllSections(false);
                setActiveTab('oneplan');
              }}
              title={
                canOpenExternalReports
                  ? 'เปิดดูรายงาน One Plan 7 ด้านของบุคคลนี้'
                  : 'ไปที่หมวด One Plan 7 ด้าน'
              }
              className={`flex flex-col items-center justify-between rounded-xl bg-white/95 p-3 text-center shadow-xs transition-all hover:bg-white hover:-translate-y-0.5 cursor-pointer border ${
                !showAllSections && activeTab === 'oneplan'
                  ? 'border-[#1D4ED8] ring-2 ring-white/80'
                  : 'border-white/80'
              }`}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E0F2FE] text-[#0284C7]">
                <ClipboardCheck className="h-4 w-4" />
              </div>
              <div className="mt-2 w-full">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  One plan
                </p>
                <p
                  className={`mt-1 text-[11px] font-semibold tabular-nums ${
                    onePlanFilledCount === 7 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {onePlanFilledCount}/7 ด้าน
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (canOpenExternalReports && onOpenCareerPlanView) {
                  didSubmitOrDiscardRef.current = true;
                  onOpenCareerPlanView(formRef.current, hasChangesRef.current);
                  return;
                }
                setShowAllSections(false);
                setActiveTab('careerplan');
              }}
              title={
                canOpenExternalReports
                  ? 'เปิดดูและจัดการแผนพัฒนาอาชีพของบุคคลนี้'
                  : 'ไปที่หมวดแผนพัฒนาอาชีพ'
              }
              className={`flex flex-col items-center justify-between rounded-xl bg-white/95 p-3 text-center shadow-xs transition-all hover:bg-white hover:-translate-y-0.5 cursor-pointer border ${
                !showAllSections && activeTab === 'careerplan'
                  ? 'border-[#1D4ED8] ring-2 ring-white/80'
                  : 'border-white/80'
              }`}
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3EAFF] text-[#6D28D9]">
                <Briefcase className="h-4 w-4" />
              </div>
              <div className="mt-2 w-full">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  แผนพัฒนาอาชีพ
                </p>
                <p
                  className={`mt-1 text-[11px] font-semibold tabular-nums ${
                    careerPlanItemCount > 0 ||
                    normalizedCareerPlan.businessGoalSummary.trim() !== ''
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }`}
                >
                  {careerPlanItemCount > 0
                    ? `${careerPlanItemCount} รายการ`
                    : normalizedCareerPlan.businessGoalSummary.trim() !== ''
                      ? 'มีข้อมูลแล้ว'
                      : 'รอข้อมูล'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                if (canOpenExternalReports && onOpenHouseholdView) {
                  didSubmitOrDiscardRef.current = true;
                  onOpenHouseholdView(formRef.current, hasChangesRef.current);
                  return;
                }
                setShowAllSections(false);
                setActiveTab('general');
                window.setTimeout(() => {
                  const el = document.getElementById('household-link-section');
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 60);
              }}
              title={
                canOpenExternalReports
                  ? 'เปิดดูรายงานครัวเรือนของบุคคลนี้'
                  : 'ดูข้อมูลการเชื่อมโยงครัวเรือน'
              }
              className="flex flex-col items-center justify-between rounded-xl bg-white/95 p-3 text-center shadow-xs transition-all hover:bg-white hover:-translate-y-0.5 cursor-pointer border border-white/80"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E6F7F5] text-[#0D9488]">
                <Home className="h-4 w-4" />
              </div>
              <div className="mt-2 w-full">
                <p className="text-xs font-bold text-slate-900 leading-tight">
                  รายงานครัวเรือน
                </p>
                <p className="mt-1 text-[11px] font-semibold text-teal-800 tabular-nums">
                  {form.hasHouseholdLink && selectedPartnerRecord
                    ? 'เชื่อมโยง 2 คน'
                    : `สมาชิก ${form.householdMemberCount} คน`}
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Notices (JPG Upload Error / Validation Alert / Restored Draft) */}
      {photoError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-900">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{photoError}</span>
          </div>
          <button
            type="button"
            onClick={() => setPhotoError('')}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {validationAlert && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{validationAlert}</span>
          </div>
          <button
            type="button"
            onClick={() => setValidationAlert('')}
            className="text-rose-700 hover:text-rose-950 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {restoredFromDraftAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-300 bg-[#D1F2E9] px-4 py-2.5 text-xs text-teal-950">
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

      {/* Main White Rounded Form Container (Matched to Template) */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-6 shadow-xs space-y-5">
        {/* Horizontal 8 Pill-Style Navigation Tabs + View Mode Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-1">
            {FORM_TABS.map((tab) => {
              const isActive = !showAllSections && activeTab === tab.id;
              const isDone = sectionStatusMap[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setShowAllSections(false);
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#468DF7] text-white shadow-xs'
                      : 'bg-[#ECF3FF] text-[#2856A3] hover:bg-[#DCEAFF]'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isActive
                        ? 'bg-white'
                        : isDone
                          ? 'bg-emerald-500'
                          : 'bg-amber-400'
                    }`}
                  />
                  <span>{tab.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowAllSections((v) => !v)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <LayoutGrid className="h-3.5 w-3.5 text-[#3B82F6]" />
            {showAllSections ? 'สลับกลับโหมดแยกหมวด' : 'ดูทั้งหมดในหน้าเดียว'}
          </button>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: ข้อมูลทั่วไป (Bento 3-Column Grid Matching Template Image)  */}
        {/* ================================================================ */}
        {renderSection('general') && (
          <div className="space-y-4">
            {showAllSections && (
              <h2 className="border-b border-slate-200 pb-2 text-sm font-bold text-slate-900">
                1. พื้นที่ดำเนินงาน กลุ่มเป้าหมาย และข้อมูลทั่วไปผู้ร่วมเรียนรู้
              </h2>
            )}

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 items-stretch">
              {/* LEFT COLUMN: 2 Stacked Cards (Top 2x2 Pastel Quadrants + Bottom Blue-Accented Rows) */}
              <div className="flex flex-col gap-4">
                {/* Top-Left Card: ข้อมูลส่วนตัว 1.1 - 1.4 (2x2 Pastel Boxes) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                        <UserCheck className="h-4 w-4" />
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        ข้อมูลยืนยันตัวตน
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      ข้อมูลหลักผู้ร่วมเรียนรู้
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Quadrant 1: Soft Blue - คำนำหน้า & ชื่อ-สกุล */}
                    <div className="rounded-xl bg-[#EBF3FE] p-3 space-y-2">
                      <label className="block text-xs font-bold text-[#1E3A8A]">
                        คำนำหน้า และชื่อ-สกุล *
                      </label>
                      <div className="grid grid-cols-12 gap-1.5">
                        <select
                          value={form.titlePrefix}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              titlePrefix: e.target.value as SurveyRecord['titlePrefix'],
                            }))
                          }
                          aria-label="คำนำหน้า"
                          className="col-span-4 rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-900 focus:border-[#3B82F6] focus:outline-none"
                        >
                          <option value="นาย">นาย</option>
                          <option value="นาง">นาง</option>
                          <option value="นางสาว">นางสาว</option>
                          <option value="อื่นๆ">อื่นๆ</option>
                        </select>
                        <input
                          type="text"
                          required
                          value={form.fullName}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, fullName: e.target.value }))
                          }
                          placeholder="ชื่อ-สกุล (ภาษาไทย)"
                          className="col-span-8 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm text-slate-900 focus:border-[#3B82F6] focus:outline-none"
                        />
                      </div>
                      {form.titlePrefix === 'อื่นๆ' && (
                        <input
                          type="text"
                          value={form.customTitlePrefix}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              customTitlePrefix: e.target.value,
                            }))
                          }
                          placeholder="ระบุคำนำหน้า..."
                          className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs focus:border-[#3B82F6] focus:outline-none"
                        />
                      )}
                    </div>

                    {/* Quadrant 2: Soft Lavender - เลขบัตรประชาชน */}
                    <div className="rounded-xl bg-[#F3EAFF] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-xs font-bold text-[#4C1D95]">
                          เลขบัตรประชาชน / บัตรรัฐ
                        </label>
                        <label className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[#5B21B6]">
                          <input
                            type="checkbox"
                            checked={!form.hasNationalId}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                hasNationalId: !e.target.checked,
                              }))
                            }
                            className="accent-violet-700"
                          />
                          ไม่มีบัตรฯ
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
                          form.hasNationalId ? 'เลข 13 หลัก' : 'เลขบัตรหน่วยงานรัฐ'
                        }
                        className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 font-mono text-xs sm:text-sm tabular-nums focus:border-violet-600 focus:outline-none"
                      />
                      {!form.hasNationalId && (
                        <input
                          type="text"
                          value={form.govCardType}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, govCardType: e.target.value }))
                          }
                          placeholder="ระบุประเภทบัตร..."
                          className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs focus:border-violet-600 focus:outline-none"
                        />
                      )}
                    </div>

                    {/* Quadrant 3: Soft Peach - เพศ */}
                    <div className="rounded-xl bg-[#FDEEE8] p-3 space-y-2">
                      <label className="block text-xs font-bold text-[#9A3412]">
                        เพศ
                      </label>
                      <div className="flex gap-1.5">
                        {(['ชาย', 'หญิง', 'ไม่ระบุ'] as const).map((g) => (
                          <label
                            key={g}
                            className={`flex flex-1 cursor-pointer items-center justify-center rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                              form.gender === g
                                ? 'border-orange-400 bg-white text-orange-950 shadow-2xs'
                                : 'border-orange-200/70 bg-white/60 text-slate-700 hover:bg-white'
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

                    {/* Quadrant 4: Soft Cream - วันเดือนปีเกิด & อายุ */}
                    <div className="rounded-xl bg-[#FEF6DF] p-3 space-y-2">
                      <div className="flex items-center justify-between gap-1">
                        <label className="text-xs font-bold text-[#854D0E]">
                          วันเกิด (พ.ศ.) & อายุ *
                        </label>
                        <label className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-amber-900">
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
                                age:
                                  !unknown && recomputed !== '' ? recomputed : p.age,
                              }));
                            }}
                            className="accent-amber-700"
                          />
                          ไม่ทราบวันเกิด
                        </label>
                      </div>
                      <div className="grid grid-cols-12 gap-1">
                        <select
                          disabled={form.birthDateUnknown}
                          value={birthParts.day}
                          onChange={(e) =>
                            handleBirthPartsChange('day', e.target.value)
                          }
                          aria-label="วันเกิด"
                          className="col-span-3 rounded-lg border border-amber-200 bg-white px-1 py-1.5 text-[11px] disabled:bg-amber-50/70"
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
                          onChange={(e) =>
                            handleBirthPartsChange('month', e.target.value)
                          }
                          aria-label="เดือนเกิด"
                          className="col-span-4 rounded-lg border border-amber-200 bg-white px-1 py-1.5 text-[11px] disabled:bg-amber-50/70"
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
                          onChange={(e) =>
                            handleBirthPartsChange('yearBE', e.target.value)
                          }
                          aria-label="ปีเกิด พ.ศ."
                          className="col-span-3 rounded-lg border border-amber-200 bg-white px-1 py-1.5 font-mono text-[11px] disabled:bg-amber-50/70"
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
                          aria-label="อายุ"
                          className="col-span-2 rounded-lg border border-amber-200 bg-white px-1.5 py-1.5 text-center font-mono text-xs font-bold text-slate-900 tabular-nums"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom-Left Card: พื้นที่ กลุ่มเป้าหมาย และเชื่อมโยงครัวเรือน (3 Blue-Accented Rows) */}
                <div className="flex-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                      <Users className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      พื้นที่ กลุ่มเป้าหมาย และการเชื่อมโยงครัวเรือน
                    </h3>
                  </div>

                  {/* Row 1: หน่วยพื้นที่ดำเนินงาน */}
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2">
                    <label className="block text-xs font-bold text-slate-900">
                      หน่วยพื้นที่ดำเนินงาน (อ.สะเดา จ.สงขลา) *
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {OPERATIONAL_UNITS.map((unit) => (
                        <label
                          key={unit}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                            form.operationalUnit === unit
                              ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A] shadow-2xs'
                              : 'border-blue-200/70 bg-white/60 text-slate-700 hover:bg-white'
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
                            className="accent-[#2563EB]"
                          />
                          <span className="truncate">{unit}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {/* Row 2: ประเภทกลุ่มผู้ร่วมเรียนรู้ */}
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2">
                    <label className="block text-xs font-bold text-slate-900">
                      ประเภทกลุ่มผู้ร่วมเรียนรู้ *
                    </label>
                    <div className="space-y-1.5">
                      {(Object.keys(TARGET_GROUP_LABELS) as TargetGroup[]).map(
                        (key) => (
                          <label
                            key={key}
                            className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                              form.targetGroup === key
                                ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A] shadow-2xs'
                                : 'border-blue-200/70 bg-white/60 text-slate-700 hover:bg-white'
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
                              className="mt-0.5 accent-[#2563EB]"
                            />
                            <span>{TARGET_GROUP_LABELS[key]}</span>
                          </label>
                        )
                      )}
                    </div>
                  </div>

                  {/* Row 3: การเชื่อมโยงครัวเรือน */}
                  <div
                    id="household-link-section"
                    className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-900">
                        การเชื่อมโยงครัวเรือน (ไม่เกิน 2 คน/ครัวเรือน)
                      </label>
                      {form.hasHouseholdLink && form.linkedLearnerId && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          จับคู่แล้ว ✓
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                          !form.hasHouseholdLink
                            ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A]'
                            : 'border-blue-200/70 bg-white/60 text-slate-700'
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
                          className="accent-[#2563EB]"
                        />
                        <Unlink className="h-3.5 w-3.5 shrink-0" />
                        <span>ไม่เชื่อมโยง</span>
                      </label>

                      <label
                        className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                          form.hasHouseholdLink
                            ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A]'
                            : 'border-blue-200/70 bg-white/60 text-slate-700'
                        }`}
                      >
                        <input
                          type="radio"
                          name="formHasHouseholdLink"
                          checked={Boolean(form.hasHouseholdLink)}
                          onChange={() =>
                            setForm((p) => ({ ...p, hasHouseholdLink: true }))
                          }
                          className="accent-[#2563EB]"
                        />
                        <Link2 className="h-3.5 w-3.5 shrink-0" />
                        <span>เชื่อมโยงครัวเรือน</span>
                      </label>
                    </div>

                    {form.hasHouseholdLink && (
                      <div className="space-y-2 rounded-lg border border-blue-200 bg-white p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-slate-800">
                            {selectedPartnerRecord
                              ? `คู่กับ: ${formatLearnerFullName(selectedPartnerRecord)}`
                              : 'เลือกรายชื่อผู้ร่วมเรียนรู้ในบ้านเดียวกัน'}
                          </span>
                          <select
                            value={form.householdLinkRelation || ''}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                householdLinkRelation: e.target.value,
                              }))
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
                          >
                            <option value="">ระบุความสัมพันธ์</option>
                            {HOUSEHOLD_LINK_RELATIONS.map((rel) => (
                              <option key={rel} value={rel}>
                                {rel}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="relative">
                          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={partnerSearchQuery}
                            onChange={(e) => setPartnerSearchQuery(e.target.value)}
                            placeholder="ค้นหาชื่อ พื้นที่ หรือบ้านเลขที่..."
                            className="w-full rounded border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs focus:border-[#3B82F6] focus:outline-none"
                          />
                        </div>

                        <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                          {allRecords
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
                            })
                            .map((cand) => {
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
                                  className={`flex w-full items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-left text-xs ${
                                    isSelected
                                      ? 'border-[#2563EB] bg-blue-50 font-bold text-blue-950'
                                      : isBlocked
                                        ? 'border-slate-200 bg-slate-100 opacity-60 cursor-not-allowed'
                                        : 'border-slate-200 bg-white hover:bg-slate-50 cursor-pointer'
                                  }`}
                                >
                                  <span className="truncate">
                                    {formatLearnerFullName(cand)} ({cand.operationalUnit})
                                  </span>
                                  <span className="shrink-0 text-[11px] text-[#2563EB]">
                                    {isSelected
                                      ? 'เลือกแล้ว'
                                      : isBlocked
                                        ? 'เต็มแล้ว'
                                        : 'เลือก'}
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* CENTER COLUMN: ลักษณะ/ประเภทผู้ร่วมเรียนรู้ * */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                      <ClipboardCheck className="h-4 w-4" />
                    </span>
                    <h3 className="text-sm font-bold text-slate-900">
                      ลักษณะ/ประเภทผู้ร่วมเรียนรู้ *
                    </h3>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">
                    ตามเกณฑ์ กสศ.
                  </span>
                </div>

                <div className="flex-1 rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2">
                  <label className="block text-xs font-bold text-slate-900">
                    เลือกลักษณะของผู้ตอบแบบสำรวจ
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    {LEARNER_CHARACTERISTIC_OPTIONS.map((opt) => {
                      const isSelected = form.learnerCharacteristic === opt;
                      return (
                        <label
                          key={opt}
                          className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                            isSelected
                              ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A] shadow-2xs'
                              : 'border-blue-200/70 bg-white/70 text-slate-700 hover:bg-white'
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
                            className="mt-0.5 accent-[#2563EB]"
                          />
                          <span className="leading-snug">{opt}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {form.learnerCharacteristic === 'ผู้พิการ' && (
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-900">
                      ระบุประเภทความพิการ:
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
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
                            className="accent-[#2563EB]"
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
                        className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                  </div>
                )}

                {(form.learnerCharacteristic === 'ผู้ด้อยโอกาสอื่น ๆ' ||
                  form.learnerCharacteristic ===
                    'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)') && (
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-1.5">
                    <label className="block text-xs font-bold text-slate-900">
                      รายละเอียดเพิ่มเติม ({form.learnerCharacteristic})
                    </label>
                    <input
                      type="text"
                      value={form.learnerCharacteristicDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerCharacteristicDetail: e.target.value,
                        }))
                      }
                      placeholder="เช่น ออกจากโรงเรียนกลางคัน จบ ม.3 ไม่ได้เรียนต่อ..."
                      className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: 2 Stacked Cards (Top 2x2 Pastel Quadrants + Bottom Housing Type & Data Notes) */}
              <div className="flex flex-col gap-4">
                {/* Top-Right Card: การศึกษา สถานภาพ สมาชิกบ้าน เบอร์โทร (2x2 Pastel Boxes) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <h3 className="text-sm font-bold text-slate-900">
                        การศึกษา สถานภาพ และติดต่อ
                      </h3>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500">
                      ข้อมูลพื้นฐาน
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Quadrant 1: Soft Blue - ระดับการศึกษา */}
                    <div className="rounded-xl bg-[#EBF3FE] p-3 space-y-1.5">
                      <label className="block text-xs font-bold text-[#1E3A8A]">
                        การศึกษาของผู้ร่วมเรียนรู้
                      </label>
                      <select
                        value={form.educationLevel}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, educationLevel: e.target.value }))
                        }
                        className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm focus:border-[#3B82F6] focus:outline-none"
                      >
                        {EDUCATION_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Quadrant 2: Soft Lavender - สถานภาพสมรส */}
                    <div className="rounded-xl bg-[#F3EAFF] p-3 space-y-1.5">
                      <label className="block text-xs font-bold text-[#4C1D95]">
                        สถานภาพสมรส (ตามจริง)
                      </label>
                      <select
                        value={form.maritalStatus}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            maritalStatus: e.target.value as SurveyRecord['maritalStatus'],
                          }))
                        }
                        className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm focus:border-violet-600 focus:outline-none"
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

                    {/* Quadrant 3: Soft Peach - จำนวนสมาชิกในครัวเรือน */}
                    <div className="rounded-xl bg-[#FDEEE8] p-3 space-y-1.5">
                      <label className="block text-xs font-bold text-[#9A3412]">
                        จำนวนสมาชิกในครัวเรือน (คน) *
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
                        className="w-full rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums focus:border-orange-500 focus:outline-none"
                      />
                    </div>

                    {/* Quadrant 4: Soft Cream - เบอร์โทรศัพท์ผู้ร่วมเรียนรู้ */}
                    <div className="rounded-xl bg-[#FEF6DF] p-3 space-y-1.5">
                      <label className="block text-xs font-bold text-[#854D0E]">
                        เบอร์โทรศัพท์ผู้ร่วมเรียนรู้
                      </label>
                      <input
                        type="tel"
                        value={form.phone}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, phone: e.target.value }))
                        }
                        placeholder="08X-XXX-XXXX"
                        className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums focus:border-amber-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Bottom-Right Card: ลักษณะที่อยู่อาศัย * */}
                <div className="flex-1 flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                          <Home className="h-4 w-4" />
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">
                          ลักษณะที่อยู่อาศัย *
                        </h3>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500">
                        สภาพความเป็นอยู่
                      </span>
                    </div>

                    <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3 space-y-2">
                      <div className="grid grid-cols-1 gap-1.5">
                        {HOUSING_TYPE_OPTIONS.map((opt) => {
                          const isSelected = form.housingType === opt;
                          return (
                            <label
                              key={opt}
                              className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                                isSelected
                                  ? 'border-[#2563EB] bg-white font-bold text-[#1E3A8A] shadow-2xs'
                                  : 'border-blue-200/70 bg-white/70 text-slate-700 hover:bg-white'
                              }`}
                            >
                              <input
                                type="radio"
                                name="housingType"
                                checked={isSelected}
                                onChange={() =>
                                  setForm((p) => ({
                                    ...p,
                                    housingType: opt,
                                    housingTypeOther:
                                      opt === 'อื่น ๆ' ? p.housingTypeOther : '',
                                  }))
                                }
                                className="mt-0.5 accent-[#2563EB]"
                              />
                              <span className="leading-snug">{opt}</span>
                            </label>
                          );
                        })}
                      </div>

                      {form.housingType === 'อื่น ๆ' && (
                        <input
                          type="text"
                          value={form.housingTypeOther}
                          onChange={(e) =>
                            setForm((p) => ({
                              ...p,
                              housingTypeOther: e.target.value,
                            }))
                          }
                          placeholder="โปรดระบุลักษณะที่อยู่อาศัยเพิ่มเติม..."
                          className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      )}
                    </div>
                  </div>

                  {liveAnomalies.length > 0 && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-950">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          จุดสังเกตข้อมูล
                        </span>
                        <span className="tabular-nums text-[11px]">
                          {liveAnomalies.length} จุด
                        </span>
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-amber-950">
                        {liveAnomalies.slice(0, 3).map((a) => (
                          <li key={a.id} className="leading-snug">
                            · <span className="font-semibold">{a.field}:</span> {a.message}
                          </li>
                        ))}
                        {liveAnomalies.length > 3 && (
                          <li className="font-semibold text-amber-800">
                            และอีก {liveAnomalies.length - 3} รายการ...
                          </li>
                        )}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: ที่อยู่และติดต่อ (1.5 - 1.7)                              */}
        {/* ================================================================ */}
        {renderSection('address') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                  <MapPin className="h-4 w-4" />
                </span>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  2. ที่อยู่ปัจจุบัน เบอร์โทรศัพท์ และผู้ติดต่อฉุกเฉิน
                </h2>
              </div>
              {(geoCodes.provinceCode !== '90' || geoCodes.districtCode !== '9010') && (
                <button
                  type="button"
                  onClick={handleQuickSetSadao}
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-[#EFF5FF] px-3 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:bg-[#DCEAFF] cursor-pointer"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  ตั้งค่าพื้นที่ อ.สะเดา จ.สงขลา
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 7 Cols: ที่อยู่ปัจจุบัน */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Home className="h-4 w-4 text-[#3B82F6]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    ที่อยู่ปัจจุบัน (เลือกจังหวัด/อำเภอ/ตำบล รหัสไปรษณีย์ขึ้นอัตโนมัติ)
                  </h3>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-[#EBF3FE] p-2.5">
                    <label className="block text-[11px] font-bold text-[#1E3A8A]">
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
                      className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="rounded-xl bg-[#F3EAFF] p-2.5">
                    <label className="block text-[11px] font-bold text-[#4C1D95]">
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
                      className="mt-1 w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="rounded-xl bg-[#FDEEE8] p-2.5">
                    <label className="block text-[11px] font-bold text-[#9A3412]">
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
                      className="mt-1 w-full rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                    />
                  </div>
                  <div className="rounded-xl bg-[#FEF6DF] p-2.5">
                    <label className="block text-[11px] font-bold text-[#854D0E]">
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
                      className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3">
                    <label className="block text-xs font-bold text-slate-900">
                      จังหวัด *
                    </label>
                    <select
                      value={geoCodes.provinceCode}
                      onChange={(e) => handleProvinceSelect(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-sm"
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

                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3">
                    <label className="block text-xs font-bold text-slate-900">
                      อำเภอ / เขต *
                    </label>
                    <select
                      disabled={!geoCodes.provinceCode}
                      value={geoCodes.districtCode}
                      onChange={(e) => handleDistrictSelect(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-sm disabled:bg-slate-100"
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

                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3">
                    <label className="block text-xs font-bold text-slate-900">
                      ตำบล / แขวง *
                    </label>
                    <select
                      disabled={!geoCodes.districtCode}
                      value={geoCodes.subdistrictCode}
                      onChange={(e) => handleSubdistrictSelect(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 text-sm disabled:bg-slate-100"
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

                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-slate-900">
                        รหัสไปรษณีย์
                      </label>
                      {selectedSubdistrictObj && (
                        <span className="text-[11px] font-semibold text-[#2563EB]">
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
                      className="mt-1 w-full rounded-lg border border-blue-200 bg-white px-2.5 py-2 font-mono text-sm tabular-nums"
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
                                  ? 'border-[#2563EB] bg-[#2563EB] text-white'
                                  : 'border-slate-300 bg-white text-slate-700'
                              }`}
                            >
                              {pc}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: 1.6 เบอร์โทรศัพท์ & 1.7 บุคคลใกล้ชิดที่ติดต่อได้ */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-[#3B82F6]" />
                  <h3 className="text-xs font-bold text-slate-900">
                    ข้อมูลการติดต่อและบุคคลใกล้ชิด
                  </h3>
                </div>

                <div className="rounded-xl bg-[#EBF3FE] p-3 space-y-1.5">
                  <label className="block text-xs font-bold text-[#1E3A8A]">
                    เบอร์โทรศัพท์ผู้ร่วมเรียนรู้
                  </label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="08X-XXX-XXXX"
                    className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 font-mono text-sm tabular-nums"
                  />
                </div>

                <div className="rounded-xl bg-[#F3EAFF] p-3 space-y-2.5">
                  <label className="block text-xs font-bold text-[#4C1D95]">
                    ชื่อบุคคลใกล้ชิดที่ติดต่อได้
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
                    placeholder="ชื่อ-สกุล ผู้ติดต่อฉุกเฉิน"
                    className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-[#4C1D95]">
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
                        className="mt-1 w-full rounded-lg border border-violet-200 bg-white px-2.5 py-2 font-mono text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#4C1D95]">
                        ความสัมพันธ์
                      </label>
                      <select
                        value={form.emergencyContact.relationship}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            emergencyContact: {
                              ...p.emergencyContact,
                              relationship: e.target
                                .value as SurveyRecord['emergencyContact']['relationship'],
                            },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-violet-200 bg-white px-2 py-2 text-sm"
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
                  {form.emergencyContact.relationship === 'อื่นๆ' && (
                    <input
                      type="text"
                      value={form.emergencyContact.relationshipOther}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          emergencyContact: {
                            ...p.emergencyContact,
                            relationshipOther: e.target.value,
                          },
                        }))
                      }
                      placeholder="ระบุความสัมพันธ์เพิ่มเติม..."
                      className="w-full rounded-lg border border-violet-200 bg-white px-3 py-1.5 text-xs"
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: บุตรและภาระพึ่งพิง (1.10 และ 1.15)                         */}
        {/* ================================================================ */}
        {renderSection('children') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                  <Baby className="h-4 w-4" />
                </span>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  3. สถานการณ์บุตรรายบุคคล และภาระพึ่งพิงในครัวเรือน
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 8 Cols: บุตร */}
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      ปัจจุบันท่านมีบุตรหรือไม่ (กรอกแยกรายบุคคล ไม่ต้องระบุชื่อ)
                    </h3>
                    <p className="text-xs text-slate-500">
                      ระบบนับจำนวนตามช่วงอายุ (0–5, 6–12, 13–18, 18+ ปี) ให้อัตโนมัติ
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({ ...p, hasChildren: false, children: [] }))
                      }
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                        !form.hasChildren
                          ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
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
                      className={`rounded-lg border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                        form.hasChildren
                          ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
                          : 'border-slate-300 text-slate-700'
                      }`}
                    >
                      มีบุตร ({form.children.length} คน)
                    </button>
                  </div>
                </div>

                {form.hasChildren && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
                      {(['0-5 ปี', '6-12 ปี', '13-18 ปี', '18 ปีขึ้นไป'] as ChildAgeGroup[]).map(
                        (grp, i) => {
                          const bgClasses = [
                            'bg-[#EBF3FE] text-[#1E3A8A]',
                            'bg-[#F3EAFF] text-[#4C1D95]',
                            'bg-[#FDEEE8] text-[#9A3412]',
                            'bg-[#FEF6DF] text-[#854D0E]',
                          ];
                          return (
                            <div
                              key={grp}
                              className={`flex items-center justify-between rounded-xl px-3 py-2 font-bold ${bgClasses[i]}`}
                            >
                              <span>อายุ {grp}</span>
                              <span className="font-mono tabular-nums">
                                {childGroupSummary[grp]} คน
                              </span>
                            </div>
                          );
                        }
                      )}
                    </div>

                    {form.children.map((child, idx) => (
                      <div
                        key={child.id}
                        className="rounded-r-xl rounded-l-sm border border-blue-200 border-l-4 border-l-[#3B82F6] bg-[#F7FAFF] p-3.5 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs sm:text-sm font-bold text-slate-900">
                            บุตรคนที่ {idx + 1} (ไม่ระบุชื่อ)
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveChild(child.id)}
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            ลบรายการ
                          </button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
                              เพศ
                            </label>
                            <select
                              value={child.gender}
                              onChange={(e) =>
                                handleUpdateChild(child.id, {
                                  gender: e.target.value as ChildSituation['gender'],
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                            >
                              <option value="ชาย">ชาย</option>
                              <option value="หญิง">หญิง</option>
                              <option value="ไม่ระบุ">ไม่ระบุ</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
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
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs sm:text-sm tabular-nums"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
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
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs sm:text-sm"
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
                            <label className="block text-[11px] font-bold text-slate-700">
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
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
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
                              placeholder="ระบุสภาพความเป็นอยู่ การเรียน สุขภาพ หรือปัญหา..."
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700">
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
                              placeholder="เช่น ทุนการศึกษา กสศ., เงินสงเคราะห์เด็ก..."
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={handleAddChild}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[#2563EB] bg-[#EFF5FF] px-4 py-2 text-xs font-bold text-[#1E3A8A] hover:bg-[#DCEAFF] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      เพิ่มข้อมูลบุตรคนที่ {form.children.length + 1}
                    </button>
                  </div>
                )}
              </div>

              {/* Right 4 Cols: ภาระพึ่งพิงในครัวเรือน */}
              <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  ในครัวเรือนของท่านมีภาระพึ่งพิงหรือไม่ *
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                      !form.hasDependents
                        ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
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
                      className="accent-[#2563EB]"
                    />
                    <span>ไม่มี</span>
                  </label>
                  <label
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-semibold ${
                      form.hasDependents
                        ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="hasDependents"
                      checked={form.hasDependents}
                      onChange={() =>
                        setForm((p) => ({ ...p, hasDependents: true }))
                      }
                      className="accent-[#2563EB]"
                    />
                    <span>มี</span>
                  </label>
                </div>

                {form.hasDependents && (
                  <div className="space-y-1.5 rounded-xl bg-[#FEF6DF] p-3">
                    <p className="text-[11px] font-bold text-[#854D0E]">
                      เลือกได้มากกว่า 1 ข้อ:
                    </p>
                    {DEPENDENT_BURDEN_OPTIONS.map((opt) => (
                      <label
                        key={opt}
                        className={`flex cursor-pointer items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                          form.dependentTypes.includes(opt)
                            ? 'border-amber-400 bg-white font-bold text-amber-950'
                            : 'border-amber-200/70 bg-white/70 text-slate-700'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={form.dependentTypes.includes(opt)}
                          onChange={() =>
                            setForm((p) => ({
                              ...p,
                              dependentTypes: toggleArrayItem(
                                p.dependentTypes,
                                opt
                              ),
                            }))
                          }
                          className="mt-0.5 accent-amber-700"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: อาชีพและการเงิน (1.11 - 1.14)                             */}
        {/* ================================================================ */}
        {renderSection('finance') && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                <Wallet className="h-4 w-4" />
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                4. อาชีพปัจจุบัน การเงินบุคคล/ครัวเรือน และความช่วยเหลือปี 2569
              </h2>
            </div>

            {/* อาชีพหลัก & อาชีพเสริม */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-[#EBF3FE] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs sm:text-sm font-bold text-[#1E3A8A]">
                    อาชีพหลักของผู้ร่วมเรียนรู้
                  </label>
                  <div className="flex gap-3 text-xs font-semibold">
                    <label className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        checked={!form.hasMainOccupation}
                        onChange={() =>
                          setForm((p) => ({ ...p, hasMainOccupation: false }))
                        }
                        className="accent-[#2563EB]"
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
                        className="accent-[#2563EB]"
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
                      className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm"
                    />
                    <select
                      value={form.mainOccupationCategory}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          mainOccupationCategory: e.target.value as OccupationCategory,
                        }))
                      }
                      className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm"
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

              <div className="rounded-xl bg-[#F3EAFF] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs sm:text-sm font-bold text-[#4C1D95]">
                    อาชีพเสริม (ถ้ามี)
                  </label>
                  <div className="flex gap-3 text-xs font-semibold">
                    <label className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        checked={!form.hasSecondaryOccupation}
                        onChange={() =>
                          setForm((p) => ({
                            ...p,
                            hasSecondaryOccupation: false,
                          }))
                        }
                        className="accent-violet-700"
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
                        className="accent-violet-700"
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
                      setForm((p) => ({
                        ...p,
                        secondaryOccupation: e.target.value,
                      }))
                    }
                    placeholder="ระบุอาชีพเสริม เช่น ขายขนม ปลูกผัก"
                    className="w-full rounded-lg border border-violet-200 bg-white px-3 py-2 text-sm"
                  />
                )}
              </div>
            </div>

            {/* การเงินบุคคล และ การเงินรวมครัวเรือน */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {/* ผู้ร่วมเรียนรู้ (คนเดียว) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  การเงินของผู้ร่วมเรียนรู้ (คนเดียว)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#EBF3FE] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1E3A8A]">รายได้/เดือน</span>
                      <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                        {(form.learnerMonthlyIncome * 12).toLocaleString()} บ./ปี
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={form.learnerMonthlyIncome}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerMonthlyIncome: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.learnerIncomeSourceDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerIncomeSourceDetail: e.target.value,
                        }))
                      }
                      placeholder="ที่มาของรายได้..."
                      className="w-full rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>

                  <div className="rounded-xl bg-[#FDEEE8] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#9A3412]">รายจ่าย/เดือน</span>
                      <span className="font-mono font-semibold text-rose-700 tabular-nums">
                        {(form.learnerMonthlyExpense * 12).toLocaleString()} บ./ปี
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={form.learnerMonthlyExpense}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerMonthlyExpense: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.learnerExpenseDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerExpenseDetail: e.target.value,
                        }))
                      }
                      placeholder="รายละเอียดรายจ่าย..."
                      className="w-full rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>

                  <div className="rounded-xl bg-[#FEF6DF] p-3 space-y-1.5">
                    <label className="block text-xs font-bold text-[#854D0E]">
                      หนี้สินรวมส่วนตัว (บาท)
                    </label>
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
                      className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.learnerDebtDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerDebtDetail: e.target.value,
                        }))
                      }
                      placeholder="แหล่งหนี้ (เช่น ธ.ก.ส., นอกระบบ)..."
                      className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs"
                    />
                  </div>

                  <div className="rounded-xl bg-[#F3EAFF] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#4C1D95]">เงินออม</span>
                      <div className="flex gap-2">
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
                            className="accent-violet-700"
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
                            className="accent-violet-700"
                          />
                          มี
                        </label>
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      disabled={!form.learnerHasSavings}
                      value={form.learnerSavingsAmount}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          learnerSavingsAmount: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      placeholder="จำนวนเงินออม (บาท)"
                      className="w-full rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 font-mono text-sm tabular-nums disabled:bg-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* การเงินรวมของครัวเรือน + ความช่วยเหลือ */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  การเงินรวมของครัวเรือน (ทุกคนในบ้าน)
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-[#1E3A8A]">
                      รายได้รวม/เดือน
                      <span className="block font-mono text-[10px] text-[#2563EB] tabular-nums">
                        {(form.householdMonthlyIncome * 12).toLocaleString()} บ./ปี
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={form.householdMonthlyIncome}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdMonthlyIncome: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.householdIncomeSourceDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdIncomeSourceDetail: e.target.value,
                        }))
                      }
                      placeholder="ที่มา..."
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                    />
                  </div>

                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-2.5 space-y-1.5">
                    <div className="text-[11px] font-bold text-[#1E3A8A]">
                      รายจ่ายรวม/เดือน
                      <span className="block font-mono text-[10px] text-rose-700 tabular-nums">
                        {(form.householdMonthlyExpense * 12).toLocaleString()} บ./ปี
                      </span>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={form.householdMonthlyExpense}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdMonthlyExpense: Math.max(
                            0,
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.householdExpenseDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdExpenseDetail: e.target.value,
                        }))
                      }
                      placeholder="รายละเอียด..."
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                    />
                  </div>

                  <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-2.5 space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#1E3A8A]">
                      หนี้สินรวมครัวเรือน (บาท)
                    </label>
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
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1.5 font-mono text-sm tabular-nums"
                    />
                    <input
                      type="text"
                      value={form.householdDebtDetail}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          householdDebtDetail: e.target.value,
                        }))
                      }
                      placeholder="รายละเอียดหนี้..."
                      className="w-full rounded-lg border border-blue-200 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                </div>

                {/* ความช่วยเหลือที่ครอบครัวเคยได้รับในปี 2569 */}
                <div className="border-t border-slate-100 pt-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs sm:text-sm font-bold text-slate-900">
                      ความช่วยเหลือที่ครอบครัวเคยได้รับในปี 2569
                    </label>
                    <div className="flex gap-3 text-xs font-semibold">
                      <label className="flex cursor-pointer items-center gap-1">
                        <input
                          type="radio"
                          checked={form.receivedAid2569}
                          onChange={() =>
                            setForm((p) => ({ ...p, receivedAid2569: true }))
                          }
                          className="accent-[#2563EB]"
                        />
                        เคยได้รับ
                      </label>
                      <label className="flex cursor-pointer items-center gap-1">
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
                          className="accent-[#2563EB]"
                        />
                        ไม่เคยได้รับ
                      </label>
                    </div>
                  </div>

                  {form.receivedAid2569 && (
                    <div className="grid grid-cols-2 gap-2">
                      {AID_TYPES_2569.map((aid) => (
                        <label
                          key={aid}
                          className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                            form.aidTypes.includes(aid)
                              ? 'border-[#2563EB] bg-[#EFF5FF] font-bold text-[#1E3A8A]'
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
                            className="accent-[#2563EB]"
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
                        className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: ความเปราะบาง และ ระดับความพร้อม (ส่วนที่ 2)               */}
        {/* ================================================================ */}
        {renderSection('vulnerability') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FDEEE8] text-[#C2410C]">
                  <ShieldAlert className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    5. ลักษณะความเปราะบาง (สูงสุด 3 ข้อ) และระดับความพร้อม
                  </h2>
                  <p className="text-xs text-slate-500">
                    เลือกแล้ว {form.vulnerabilities.length} / 3 ข้อ
                  </p>
                </div>
              </div>
              {vulnLimitNotice && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                  <AlertCircle className="h-4 w-4" />
                  เลือกความเปราะบางได้สูงสุด 3 ข้อเท่านั้น (กรุณายกเลิกข้อเดิมก่อน)
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Left 8 Cols: 16 ข้อ */}
              <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <label className="block text-xs font-bold text-slate-800">
                  ลักษณะความเปราะบางและการด้อยโอกาส (เลือกได้สูงสุด 3 ข้อ)
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {VULNERABILITY_OPTIONS.map((opt) => {
                    const selected = form.vulnerabilities.includes(opt);
                    const disabled = !selected && form.vulnerabilities.length >= 3;
                    return (
                      <label
                        key={opt}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                          selected
                            ? 'border-orange-400 bg-[#FDEEE8] font-bold text-orange-950'
                            : disabled
                              ? 'border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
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

              {/* Right 4 Cols: ระดับความพร้อม + บริบท */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <div className="rounded-2xl border border-slate-200 bg-[#EFF5FF] p-4 space-y-3">
                  <label className="block text-xs font-bold text-[#1E3A8A]">
                    ระดับความพร้อมของผู้ร่วมเรียนรู้ *
                  </label>
                  <div className="grid grid-cols-3 gap-2">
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
                          className={`flex cursor-pointer items-center justify-center rounded-xl border py-2.5 text-sm font-bold transition-colors ${
                            active
                              ? activeCls
                              : 'border-blue-200 bg-white text-slate-700 hover:bg-slate-50'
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

                <div className="flex-1 rounded-2xl border border-slate-200 bg-[#FEF6DF] p-4 space-y-2">
                  <label className="block text-xs font-bold text-[#854D0E]">
                    อธิบายบริบทความเปราะบาง (แสดงในรายงาน One Plan)
                  </label>
                  <textarea
                    rows={5}
                    value={form.vulnerabilityNarrative}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        vulnerabilityNarrative: e.target.value,
                      }))
                    }
                    placeholder="อธิบายภาพรวมบริบทความเปราะบางของครอบครัว เช่น กลุ่มเปราะบางรายได้น้อย มีภาระดูแลผู้ป่วย..."
                    className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm focus:border-amber-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 6: One Plan 7 ด้าน (ส่วนที่ 3)                               */}
        {/* ================================================================ */}
        {renderSection('oneplan') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                  <Calendar className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    6. สถานการณ์ครัวเรือน 7 ด้าน (ตาราง One Plan)
                  </h2>
                  <p className="text-xs text-slate-500">
                    กรอกแล้ว {onePlanFilledCount}/7 ด้าน (ช่องสีครีมอ่อน = ยังไม่ได้กรอกข้อมูล)
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePrefillOnePlanFromSurvey}
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF5FF] px-3 py-1.5 text-xs font-bold text-[#1E3A8A] hover:bg-[#DCEAFF] cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#2563EB]" />
                ดึงข้อมูลการเงิน/อาชีพ/บุตร เติมลงช่องว่างอัตโนมัติ
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-blue-200">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#EBF3FE] text-xs font-bold text-[#1E3A8A]">
                  <tr>
                    <th className="w-[18%] border-b border-r border-blue-200 px-3 py-2.5">
                      ประเด็น (7 ด้าน)
                    </th>
                    <th className="w-[39%] border-b border-r border-blue-200 px-3 py-2.5">
                      สถานการณ์ปัจจุบัน
                    </th>
                    <th className="w-[43%] border-b border-blue-200 px-3 py-2.5">
                      ความต้องการ / สิ่งที่ต้องพัฒนา และภาคีที่ร่วมแก้ปัญหา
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
                        id={`oneplan-row-${aspect.key}`}
                        key={aspect.key}
                        className={`align-top transition-colors ${
                          isAspectEmpty ? 'bg-[#FFFBF2]' : 'bg-white'
                        }`}
                      >
                        <td className="border-r border-slate-200 bg-[#F4F8FF] px-3 py-3 text-xs font-bold text-slate-900 sm:text-sm">
                          <div>
                            {aspect.number}. {aspect.label}
                          </div>
                          {isAspectEmpty && (
                            <span className="mt-1 inline-block text-[11px] font-semibold text-amber-800">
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
                            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm focus:border-[#3B82F6] focus:outline-none ${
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
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs sm:text-sm focus:border-[#3B82F6] focus:outline-none"
                          />

                          <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-700">
                                ภาคีด้านนี้
                                {aspectPartners.length > 0
                                  ? ` (${aspectPartners.length})`
                                  : ' (ไม่บังคับ)'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAspectCustomPartnerInput('');
                                  setOpenAspectPartnerKey((prev) =>
                                    prev === aspect.key ? null : aspect.key
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded border border-blue-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#1E3A8A] hover:bg-blue-50 cursor-pointer"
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
                                    onClick={() =>
                                      toggleAspectPartner(aspect.key, partner)
                                    }
                                    title="คลิกเพื่อลบภาคีนี้"
                                    className="inline-flex items-center gap-1 rounded border border-blue-300 bg-[#EFF5FF] px-2 py-0.5 text-[11px] font-medium text-[#1E3A8A] hover:bg-blue-100 cursor-pointer"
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
                                            ? 'border-[#2563EB] bg-[#EFF5FF] font-semibold text-[#1E3A8A]'
                                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={() =>
                                            toggleAspectPartner(aspect.key, agency)
                                          }
                                          className="mt-0.5 accent-[#2563EB]"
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
                                    onChange={(e) =>
                                      setAspectCustomPartnerInput(e.target.value)
                                    }
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleAddCustomAspectPartner(aspect.key);
                                      }
                                    }}
                                    placeholder="พิมพ์เพิ่มชื่อภาคีเฉพาะด้านนี้..."
                                    className="flex-1 rounded border border-slate-300 px-2.5 py-1 text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleAddCustomAspectPartner(aspect.key)
                                    }
                                    className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-[#2563EB] bg-white px-2.5 py-1 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-50 cursor-pointer"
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
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 7: พี่เลี้ยง ภาคี และผู้สำรวจ (ส่วนที่ 4)                  */}
        {/* ================================================================ */}
        {renderSection('support') && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EFF5FF] text-[#3B82F6]">
                <HeartHandshake className="h-4 w-4" />
              </span>
              <h2 className="text-sm sm:text-base font-bold text-slate-900">
                7. อาชีพที่สนใจ ความต้องการพัฒนา พี่เลี้ยง และผู้ลงพื้นที่สำรวจ
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl bg-[#EBF3FE] p-4 space-y-2.5">
                <label className="block text-xs font-bold text-[#1E3A8A]">
                  ประเภทอาชีพที่สนใจพัฒนา / ต่อยอด
                </label>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
                  {OCCUPATION_CATEGORIES.map((cat) => (
                    <label
                      key={cat}
                      className={`flex cursor-pointer items-center justify-center rounded-lg border py-1.5 text-xs font-semibold ${
                        form.interestedOccupationCategory === cat
                          ? 'border-[#2563EB] bg-white text-[#1E3A8A] shadow-2xs'
                          : 'border-blue-200/70 bg-white/70 text-slate-700'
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
                  placeholder="ระบุรายละเอียดอาชีพที่สนใจ เช่น ช่างเชื่อม ทำขนมไทย..."
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl bg-[#F3EAFF] p-4 space-y-2">
                <label className="block text-xs font-bold text-[#4C1D95]">
                  ความต้องการพัฒนาเพิ่มเติมด้านอาชีพ (เลือกได้หลายข้อ)
                </label>
                {CAREER_NEED_OPTIONS.map((need) => (
                  <label
                    key={need}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                      form.careerDevelopmentNeeds.includes(need)
                        ? 'border-violet-400 bg-white font-bold text-violet-950'
                        : 'border-violet-200/70 bg-white/70 text-slate-700'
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
                      className="accent-violet-700"
                    />
                    {need}
                  </label>
                ))}
              </div>
            </div>

            {/* พี่เลี้ยงแยกตามพื้นที่ + ผู้ลงพื้นที่สำรวจ */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-900">
                      พี่เลี้ยงผู้ร่วมเรียนรู้ (พื้นที่: {form.operationalUnit})
                    </label>
                    <p className="text-[11px] text-slate-600">
                      เลือกชื่อพี่เลี้ยงของพื้นที่นี้ หรือเพิ่มชื่อใหม่เพื่อบันทึกไว้ใช้ซ้ำ
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMentorManage((v) => !v)}
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-blue-50 cursor-pointer"
                  >
                    {showMentorManage
                      ? 'ซ่อนรายชื่อ'
                      : `จัดการรายชื่อ (${savedMentorsForUnit.length})`}
                  </button>
                </div>

                <select
                  value={form.mentorName}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, mentorName: e.target.value }))
                  }
                  aria-label="เลือกชื่อพี่เลี้ยงผู้ร่วมเรียนรู้"
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">
                    -- เลือกชื่อพี่เลี้ยง ({form.operationalUnit}) --
                  </option>
                  {mentorOptionsForUnit.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  {form.mentorName.trim() &&
                    !mentorOptionsForUnit.includes(form.mentorName.trim()) && (
                      <option value={form.mentorName}>
                        {form.mentorName} (ค่าที่เลือกไว้)
                      </option>
                    )}
                </select>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMentorInput}
                    onChange={(e) => setNewMentorInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveMentorName(newMentorInput);
                      }
                    }}
                    placeholder={`เพิ่มชื่อพี่เลี้ยงใหม่ (${form.operationalUnit})...`}
                    className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveMentorName(newMentorInput)}
                    disabled={!newMentorInput.trim()}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#2563EB] bg-white px-3 py-2 text-xs font-bold text-[#1E3A8A] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    บันทึกและเลือก
                  </button>
                </div>

                {form.mentorName.trim() &&
                  !savedMentorsForUnit.includes(form.mentorName.trim()) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                      <span>
                        "{form.mentorName}" ยังไม่ได้บันทึกเข้าพื้นที่ {form.operationalUnit}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSaveMentorName(form.mentorName)}
                        className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2 py-1 text-xs font-semibold text-amber-900 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        บันทึกเข้าพื้นที่นี้
                      </button>
                    </div>
                  )}

                {showMentorManage && (
                  <div className="rounded-lg border border-blue-200 bg-white p-3 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      รายชื่อพี่เลี้ยงพื้นที่ {form.operationalUnit} ({savedMentorsForUnit.length} คน)
                    </p>
                    {savedMentorsForUnit.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        ยังไม่มีรายชื่อพี่เลี้ยงที่บันทึกไว้ในพื้นที่นี้
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {savedMentorsForUnit.map((name) => (
                          <div
                            key={name}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              form.mentorName === name
                                ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setForm((p) => ({ ...p, mentorName: name }))
                              }
                              className="cursor-pointer hover:underline"
                            >
                              {name}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSavedMentor(name)}
                              aria-label={`ลบชื่อพี่เลี้ยง ${name}`}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-r-xl rounded-l-sm border-l-4 border-l-[#3B82F6] bg-[#EFF5FF] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-900">
                      ชื่อผู้ลงพื้นที่สำรวจ (ใช้ร่วมกันทุกพื้นที่)
                    </label>
                    <p className="text-[11px] text-slate-600">
                      เลือกชื่อผู้บันทึกข้อมูล หรือเพิ่มชื่อใหม่เพื่อใช้ซ้ำได้ทุกพื้นที่
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSurveyorManage((v) => !v)}
                    className="rounded-lg border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-blue-50 cursor-pointer"
                  >
                    {showSurveyorManage
                      ? 'ซ่อนรายชื่อ'
                      : `จัดการรายชื่อ (${savedSurveyors.length})`}
                  </button>
                </div>

                <select
                  value={form.surveyedBy}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, surveyedBy: e.target.value }))
                  }
                  aria-label="เลือกชื่อผู้ลงพื้นที่สำรวจ"
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="">-- เลือกชื่อผู้ลงพื้นที่สำรวจ --</option>
                  {surveyorOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  {form.surveyedBy.trim() &&
                    !surveyorOptions.includes(form.surveyedBy.trim()) && (
                      <option value={form.surveyedBy}>
                        {form.surveyedBy} (ค่าที่เลือกไว้)
                      </option>
                    )}
                </select>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSurveyorInput}
                    onChange={(e) => setNewSurveyorInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveSurveyorName(newSurveyorInput);
                      }
                    }}
                    placeholder="เพิ่มชื่อผู้ลงพื้นที่สำรวจใหม่..."
                    className="flex-1 rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveSurveyorName(newSurveyorInput)}
                    disabled={!newSurveyorInput.trim()}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-[#2563EB] bg-white px-3 py-2 text-xs font-bold text-[#1E3A8A] hover:bg-blue-50 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    บันทึกและเลือก
                  </button>
                </div>

                {form.surveyedBy.trim() &&
                  !savedSurveyors.includes(form.surveyedBy.trim()) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                      <span>
                        "{form.surveyedBy}" ยังไม่ได้บันทึกไว้ในรายชื่อประจำ
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSaveSurveyorName(form.surveyedBy)}
                        className="inline-flex items-center gap-1 rounded border border-amber-400 bg-white px-2 py-1 text-xs font-semibold text-amber-900 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        บันทึกเป็นตัวเลือกถาวร
                      </button>
                    </div>
                  )}

                {showSurveyorManage && (
                  <div className="rounded-lg border border-blue-200 bg-white p-3 space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      รายชื่อผู้ลงพื้นที่สำรวจ ({savedSurveyors.length} คน)
                    </p>
                    {savedSurveyors.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        ยังไม่มีรายชื่อผู้ลงพื้นที่สำรวจที่บันทึกไว้
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {savedSurveyors.map((name) => (
                          <div
                            key={name}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                              form.surveyedBy === name
                                ? 'border-[#2563EB] bg-[#EFF5FF] text-[#1E3A8A]'
                                : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setForm((p) => ({ ...p, surveyedBy: name }))
                              }
                              className="cursor-pointer hover:underline"
                            >
                              {name}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSavedSurveyor(name)}
                              aria-label={`ลบชื่อผู้สำรวจ ${name}`}
                              className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 8: แผนอาชีพและแผนพัฒนาธุรกิจ (ส่วนที่ 5)                    */}
        {/* ================================================================ */}
        {renderSection('careerplan') && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F3EAFF] text-[#6D28D9]">
                <Briefcase className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  8. แผนอาชีพและแผนพัฒนาธุรกิจ (รายบุคคล / รายครัวเรือน)
                </h2>
                <p className="text-xs text-slate-500">
                  บันทึกกลุ่มอาชีพที่ต้องการ ทุน/ทรัพยากรที่มีอยู่เดิม และความต้องการพัฒนาอาชีพ
                </p>
              </div>
            </div>

            <CareerPlanEditor
              value={form.careerPlan}
              onChange={(nextPlan) =>
                setForm((prev) => ({ ...prev, careerPlan: nextPlan }))
              }
              compact
            />
          </div>
        )}

        {/* Section-to-Section Next / Previous Navigation (Visible in Tab Mode) */}
        {!showAllSections && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={activeTabIndex <= 0}
              onClick={() => {
                if (activeTabIndex > 0) {
                  setActiveTab(FORM_TABS[activeTabIndex - 1].id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {activeTabIndex > 0
                ? `ก่อนหน้า: ${FORM_TABS[activeTabIndex - 1].shortLabel}`
                : 'หมวดแรก'}
            </button>

            <span className="text-xs font-medium text-slate-500 tabular-nums">
              หมวด {activeTabIndex + 1} จาก {FORM_TABS.length}
            </span>

            {activeTabIndex < FORM_TABS.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab(FORM_TABS[activeTabIndex + 1].id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#468DF7] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#3478E5] cursor-pointer"
              >
                ถัดไป: {FORM_TABS[activeTabIndex + 1].shortLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                บันทึกข้อมูลแบบสำรวจครบทั้งหมด
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Save Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-white px-5 py-3.5 shadow-xs">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB]" />
          <span>
            ระบบบันทึกร่างอัตโนมัติลงเครื่องตลอดเวลา (รองรับออฟไลน์) · กด "บันทึกข้อมูลแบบสำรวจ" เมื่อกรอกครบถ้วน
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleManualDraftClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FEF3C7] px-3.5 py-2 text-xs sm:text-sm font-bold text-amber-950 hover:bg-[#FDE68A] cursor-pointer"
          >
            <FileCheck2 className="h-4 w-4 text-amber-800" />
            บันทึกร่างไว้ก่อน
          </button>
          <button
            type="button"
            onClick={handleDiscardClick}
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs sm:text-sm font-semibold text-rose-900 hover:bg-rose-100 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3C7AF5] px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-xs hover:bg-[#2B68E0] cursor-pointer"
          >
            <Save className="h-4 w-4" />
            บันทึกข้อมูลแบบสำรวจ
          </button>
        </div>
      </div>
    </form>
  );
};

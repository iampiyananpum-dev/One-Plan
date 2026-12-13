import {
  ONE_PLAN_ASPECT_META,
  SpecialDataFilter,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';

export type AnomalySeverity = 'error' | 'warning';

export interface SurveyAnomaly {
  id: string;
  recordId: string;
  fullName: string;
  operationalUnit: string;
  field: string;
  severity: AnomalySeverity;
  message: string;
}

/**
 * ตรวจสอบความถูกต้องของเลขประจำตัวประชาชนไทย 13 หลัก (Mod 11 Checksum)
 */
export function isValidThaiNationalId(id: string): boolean {
  const cleaned = id.replace(/\D/g, '');
  if (cleaned.length !== 13) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(cleaned[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(cleaned[12]);
}

export function parseBirthDatePartsBE(birthDate: string): {
  day: number | '';
  month: number | '';
  yearBE: number | '';
} {
  if (!birthDate) return { day: '', month: '', yearBE: '' };
  // Format DD/MM/YYYY (พ.ศ.)
  const slashMatch = birthDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    return {
      day: d || '',
      month: m || '',
      yearBE: y < 2300 ? y + 543 : y,
    };
  }
  // Legacy format YYYY-MM-DD (ค.ศ.)
  const dashMatch = birthDate.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (dashMatch) {
    const y = Number(dashMatch[1]);
    const m = Number(dashMatch[2]);
    const d = Number(dashMatch[3]);
    return {
      day: d || '',
      month: m || '',
      yearBE: y < 2300 ? y + 543 : y,
    };
  }
  return { day: '', month: '', yearBE: '' };
}

export function calculateAgeFromBirthDate(birthDate: string): number | '' {
  if (!birthDate) return '';
  const { day, month, yearBE } = parseBirthDatePartsBE(birthDate);
  if (yearBE === '') return '';
  if (day !== '' && month !== '') {
    const yearAD = Number(yearBE) - 543;
    const dob = new Date(yearAD, Number(month) - 1, Number(day));
    if (Number.isNaN(dob.getTime())) return '';
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const mDiff = today.getMonth() - dob.getMonth();
    if (mDiff < 0 || (mDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age >= 0 && age <= 120 ? age : '';
  }
  const approxAge = new Date().getFullYear() + 543 - Number(yearBE);
  return approxAge >= 0 && approxAge <= 120 ? approxAge : '';
}

export function detectRecordAnomalies(
  record: SurveyRecord,
  allRecords: SurveyRecord[] = []
): SurveyAnomaly[] {
  if (record.deleted) return [];
  const anomalies: SurveyAnomaly[] = [];
  const nameLabel = record.fullName.trim() || '(ยังไม่ระบุชื่อ-สกุล)';

  const push = (
    code: string,
    field: string,
    severity: AnomalySeverity,
    message: string
  ) => {
    anomalies.push({
      id: `${record.id}-${code}`,
      recordId: record.id,
      fullName: nameLabel,
      operationalUnit: record.operationalUnit,
      field,
      severity,
      message,
    });
  };

  // 1. ชื่อ-สกุล และอายุ
  if (!record.fullName.trim()) {
    push('missing_name', 'ชื่อ-สกุล', 'error', 'ยังไม่ได้กรอกชื่อ-สกุลผู้ร่วมเรียนรู้');
  }

  const numericAge = typeof record.age === 'number' ? record.age : Number(record.age);
  if (record.age === '' || Number.isNaN(numericAge) || numericAge <= 0 || numericAge > 110) {
    push('invalid_age', 'อายุ', 'warning', 'อายุไม่อยู่ในช่วงปกติ (ควรอยู่ระหว่าง 1–110 ปี)');
  } else if (numericAge < 15) {
    push('underage_learner', 'อายุ', 'warning', `ผู้ร่วมเรียนรู้มีอายุ ${numericAge} ปี (ต่ำกว่าเกณฑ์ประชากรวัยแรงงาน 15 ปี)`);
  }

  // 2. เลขบัตรประชาชน & เลขซ้ำ
  const cleanedId = record.nationalId.replace(/\D/g, '');
  if (record.hasNationalId) {
    if (!cleanedId) {
      push('missing_nid', 'เลขบัตรประชาชน', 'error', 'ระบุว่ามีบัตรประชาชน แต่ยังไม่ได้กรอกเลข 13 หลัก');
    } else if (cleanedId.length !== 13) {
      push('incomplete_nid', 'เลขบัตรประชาชน', 'error', `เลขบัตรประชาชนมี ${cleanedId.length} หลัก (ต้องมี 13 หลัก)`);
    } else if (!isValidThaiNationalId(cleanedId)) {
      push('checksum_nid', 'เลขบัตรประชาชน', 'error', 'เลขบัตรประชาชน 13 หลักไม่ผ่านการตรวจสอบรหัสตรวจสอบ (Check Digit ผิดพลาด)');
    }
  } else if (!record.govCardType.trim() && !record.nationalId.trim()) {
    push('missing_gov_card', 'บัตรหน่วยงานรัฐ', 'warning', 'ไม่มีบัตรประชาชน ควรระบุประเภทบัตรหรือเลขบัตรที่หน่วยงานรัฐออกให้');
  }

  if (cleanedId.length === 13 && allRecords.length > 0) {
    const duplicates = allRecords.filter(
      (r) => !r.deleted && r.id !== record.id && r.nationalId.replace(/\D/g, '') === cleanedId
    );
    if (duplicates.length > 0) {
      push(
        'duplicate_nid',
        'ข้อมูลซ้ำ',
        'error',
        `พบเลขบัตรประชาชนซ้ำกับรายการของ "${duplicates[0].fullName || 'ไม่ระบุชื่อ'}"`
      );
    }
  }

  // 3. เบอร์โทรศัพท์
  const cleanedPhone = record.phone.replace(/\D/g, '');
  if (!cleanedPhone) {
    push('missing_phone', 'เบอร์โทรศัพท์', 'warning', 'ยังไม่ได้กรอกเบอร์โทรศัพท์ติดต่อ');
  } else if (cleanedPhone.length < 9 || cleanedPhone.length > 10 || !cleanedPhone.startsWith('0')) {
    push('invalid_phone', 'เบอร์โทรศัพท์', 'warning', `เบอร์โทรศัพท์ "${record.phone}" รูปแบบไม่ถูกต้อง (ควรขึ้นต้นด้วย 0 และมี 9–10 หลัก)`);
  }

  // 4. จำนวนสมาชิกครัวเรือน & บุตร
  if (record.householdMemberCount < 1) {
    push('invalid_members', 'สมาชิกครัวเรือน', 'error', 'จำนวนสมาชิกในครัวเรือนต้องมีอย่างน้อย 1 คน');
  }
  if (record.hasChildren && record.children.length === 0) {
    push('children_empty', 'ข้อมูลบุตร', 'error', 'ระบุว่ามีบุตร แต่ยังไม่ได้เพิ่มข้อมูลสถานการณ์บุตรรายบุคคล');
  }
  if (record.hasChildren && record.children.length + 1 > record.householdMemberCount) {
    push(
      'children_exceed_members',
      'สมาชิกครัวเรือน',
      'warning',
      `จำนวนบุตร (${record.children.length} คน) + ผู้ร่วมเรียนรู้ มากกว่าจำนวนสมาชิกในครัวเรือน (${record.householdMemberCount} คน)`
    );
  }
  record.children.forEach((child, idx) => {
    if (child.age === '' || Number(child.age) < 0 || Number(child.age) > 70) {
      push(`child_age_${idx}`, `บุตรคนที่ ${idx + 1}`, 'warning', `บุตรคนที่ ${idx + 1} ยังไม่ได้ระบุอายุหรืออายุผิดปกติ`);
    }
    if (!child.situation.trim()) {
      push(`child_sit_${idx}`, `บุตรคนที่ ${idx + 1}`, 'warning', `บุตรคนที่ ${idx + 1} ยังไม่ได้กรอกสถานการณ์รายบุคคล`);
    }
  });

  // 5. ความขัดแย้งด้านการเงิน (รายได้ / รายจ่าย / หนี้สิน / เงินออม)
  if (
    record.learnerMonthlyIncome > record.householdMonthlyIncome &&
    record.householdMonthlyIncome > 0
  ) {
    push(
      'income_mismatch',
      'รายได้บุคคล/ครัวเรือน',
      'error',
      `รายได้ผู้ร่วมเรียนรู้ (${record.learnerMonthlyIncome.toLocaleString()} บ./ด.) สูงกว่ารายได้รวมครัวเรือน (${record.householdMonthlyIncome.toLocaleString()} บ./ด.)`
    );
  }
  if (
    record.learnerMonthlyExpense > record.householdMonthlyExpense &&
    record.householdMonthlyExpense > 0
  ) {
    push(
      'expense_mismatch',
      'รายจ่ายบุคคล/ครัวเรือน',
      'error',
      `รายจ่ายผู้ร่วมเรียนรู้ (${record.learnerMonthlyExpense.toLocaleString()} บ./ด.) สูงกว่ารายจ่ายรวมครัวเรือน (${record.householdMonthlyExpense.toLocaleString()} บ./ด.)`
    );
  }
  if (
    record.learnerDebt > record.householdDebt &&
    record.householdDebt > 0
  ) {
    push(
      'debt_mismatch',
      'หนี้สินบุคคล/ครัวเรือน',
      'warning',
      `หนี้สินผู้ร่วมเรียนรู้ (${record.learnerDebt.toLocaleString()} บ.) สูงกว่าหนี้สินรวมครัวเรือน (${record.householdDebt.toLocaleString()} บ.)`
    );
  }
  if (
    record.householdMonthlyIncome > 0 &&
    record.householdMonthlyExpense > record.householdMonthlyIncome * 1.5
  ) {
    push(
      'deficit_high',
      'ดุลการเงินครัวเรือน',
      'warning',
      `รายจ่ายครัวเรือนสูงกว่ารายได้เกิน 1.5 เท่า (ขาดดุล ${(record.householdMonthlyExpense - record.householdMonthlyIncome).toLocaleString()} บ./เดือน)`
    );
  }
  if (record.learnerHasSavings && record.learnerSavingsAmount <= 0) {
    push('savings_zero', 'เงินออม', 'warning', 'ระบุว่า "มีเงินออม" แต่ยอดเงินออมเป็น 0 บาท');
  }
  if (!record.learnerHasSavings && record.learnerSavingsAmount > 0) {
    push('savings_conflict', 'เงินออม', 'warning', 'ระบุว่า "ไม่มีเงินออม" แต่กรอกจำนวนเงินออมมากกว่า 0 บาท');
  }

  // 6. ความเปราะบาง (ต้องไม่เกิน 3 ข้อ และควรมีอย่างน้อย 1 ข้อ)
  if (record.vulnerabilities.length === 0) {
    push('no_vulnerability', 'ความเปราะบาง', 'warning', 'ยังไม่ได้เลือกลักษณะความเปราะบาง (เลือกได้สูงสุด 3 ข้อ)');
  } else if (record.vulnerabilities.length > 3) {
    push('too_many_vulnerabilities', 'ความเปราะบาง', 'error', `เลือกลักษณะความเปราะบาง ${record.vulnerabilities.length} ข้อ (เกินกำหนดสูงสุด 3 ข้อ)`);
  }

  // 7. สถานการณ์ครัวเรือน One Plan 7 ด้าน
  const missingAspects = ONE_PLAN_ASPECT_META.filter(
    (m) =>
      !record.onePlan[m.key].currentSituation.trim() &&
      !record.onePlan[m.key].developmentNeed.trim()
  ).map((m) => m.label);

  if (missingAspects.length === 7) {
    push('oneplan_empty', 'One Plan 7 ด้าน', 'warning', 'ยังไม่ได้บันทึกข้อมูลสถานการณ์ครัวเรือน 7 ด้าน (One Plan)');
  } else if (missingAspects.length > 0) {
    push(
      'oneplan_partial',
      'One Plan 7 ด้าน',
      'warning',
      `ข้อมูล One Plan ยังไม่ครบ ${missingAspects.length} ด้าน: ${missingAspects.join(', ')}`
    );
  }

  // 8. ภาระพึ่งพิง / ลักษณะที่อยู่อาศัย / ลักษณะผู้ร่วมเรียนรู้
  if (record.hasDependents && (!record.dependentTypes || record.dependentTypes.length === 0)) {
    push('dependents_empty', 'ภาระพึ่งพิง', 'warning', 'ระบุว่าครัวเรือนมีภาระพึ่งพิง แต่ยังไม่ได้เลือกข้อย่อย');
  }
  if (!record.housingType) {
    push('housing_missing', 'ลักษณะที่อยู่อาศัย', 'warning', 'ยังไม่ได้ระบุลักษณะที่อยู่อาศัยของครัวเรือน');
  } else if (record.housingType === 'อื่น ๆ' && !record.housingTypeOther?.trim()) {
    push('housing_other_empty', 'ลักษณะที่อยู่อาศัย', 'warning', 'เลือกลักษณะที่อยู่อาศัย "อื่น ๆ" แต่ยังไม่ได้ระบุรายละเอียด');
  }
  if (!record.learnerCharacteristic) {
    push('learner_char_missing', 'ลักษณะผู้ร่วมเรียนรู้', 'error', 'ยังไม่ได้ระบุลักษณะ/ประเภทผู้ร่วมเรียนรู้ (ผู้ตอบแบบสำรวจ)');
  } else if (record.learnerCharacteristic === 'ผู้พิการ' && !record.learnerDisabilityType) {
    push('disability_type_missing', 'ลักษณะผู้ร่วมเรียนรู้', 'warning', 'เลือกลักษณะ "ผู้พิการ" แต่ยังไม่ได้ระบุประเภทความพิการ');
  } else if (
    record.learnerCharacteristic === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)' &&
    !record.learnerCharacteristicDetail?.trim()
  ) {
    push('youth_detail_missing', 'ลักษณะผู้ร่วมเรียนรู้', 'warning', 'เลือก "เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)" กรุณาระบุรายละเอียดเพิ่มเติม');
  }

  return anomalies;
}

export function detectAllAnomalies(records: SurveyRecord[]): SurveyAnomaly[] {
  const active = records.filter((r) => !r.deleted);
  return active.flatMap((rec) => detectRecordAnomalies(rec, active));
}

export interface RecordSpecialBadge {
  key: string;
  label: string;
  tone: 'lavender' | 'sky' | 'peach' | 'mint' | 'rose';
}

export interface RecordHighlightInfo {
  anomalies: SurveyAnomaly[];
  onePlanFilledCount: number;
  hasCareerPlan: boolean;
  missingItems: string[];
  isIncomplete: boolean;
  specialBadges: RecordSpecialBadge[];
  isFinancialDeficit: boolean;
  isDisabilityOrDependent: boolean;
  isOutOfSchoolYouth: boolean;
  hasChildOutOrRisk: boolean;
  isLinkedHousehold: boolean;
}

export function getRecordCompletenessAndTags(
  record: SurveyRecord,
  allRecords: SurveyRecord[] = []
): RecordHighlightInfo {
  const anomalies = detectRecordAnomalies(record, allRecords);

  const onePlanFilledCount = ONE_PLAN_ASPECT_META.filter(
    (m) =>
      record.onePlan[m.key].currentSituation.trim().length > 0 ||
      record.onePlan[m.key].developmentNeed.trim().length > 0
  ).length;

  const cp = normalizeCareerPlan(record.careerPlan);
  const hasCareerPlan =
    cp.desiredOccupations.length > 0 ||
    cp.existingCapitals.length > 0 ||
    cp.developmentNeeds.length > 0;

  const missingItems: string[] = [];
  if (!record.fullName.trim()) missingItems.push('ยังไม่ระบุชื่อ-สกุล');
  const cleanedNid = record.nationalId.replace(/\D/g, '');
  if (record.hasNationalId && cleanedNid.length !== 13) {
    missingItems.push('เลขบัตร 13 หลักไม่ครบ');
  }
  if (!record.phone.trim()) missingItems.push('ไม่มีเบอร์โทร');
  if (record.vulnerabilities.length === 0) {
    missingItems.push('ยังไม่ระบุความเปราะบาง');
  }
  if (onePlanFilledCount < 7) {
    missingItems.push(`One Plan ${onePlanFilledCount}/7 ด้าน`);
  }
  if (!hasCareerPlan) {
    missingItems.push('ยังไม่มีแผนอาชีพ');
  }

  const isIncomplete =
    anomalies.length > 0 || onePlanFilledCount < 7 || !hasCareerPlan;

  const specialBadges: RecordSpecialBadge[] = [];
  if (record.targetGroup === 'eef_scholarship_household') {
    specialBadges.push({
      key: 'eef',
      label: 'ทุนเสมอภาค กสศ.',
      tone: 'mint',
    });
  }
  const isDisabled =
    record.learnerCharacteristic === 'ผู้พิการ' ||
    record.vulnerabilities.some((v) => v.includes('พิการ') || v.includes('ติดเตียง'));
  if (isDisabled) {
    specialBadges.push({
      key: 'disabled',
      label:
        record.learnerCharacteristic === 'ผู้พิการ' && record.learnerDisabilityType
          ? `ผู้พิการ (${record.learnerDisabilityType})`
          : 'ผู้พิการ/ติดเตียง',
      tone: 'lavender',
    });
  }
  const isOutOfSchoolYouth =
    record.learnerCharacteristic === 'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)';
  if (isOutOfSchoolYouth) {
    specialBadges.push({
      key: 'youth',
      label: 'เยาวชนนอกระบบ 15-24 ปี',
      tone: 'sky',
    });
  }
  if (record.hasDependents) {
    specialBadges.push({
      key: 'dependents',
      label:
        record.dependentTypes && record.dependentTypes.length > 0
          ? `พึ่งพิง (${record.dependentTypes.length})`
          : 'มีภาระพึ่งพิง',
      tone: 'peach',
    });
  }
  const hasChildOutOrRisk =
    record.hasChildren &&
    record.children.some(
      (c) =>
        c.educationStatus === 'หลุดระบบการศึกษา' ||
        c.educationStatus === 'ไม่ได้รับการศึกษา'
    );
  if (hasChildOutOrRisk) {
    specialBadges.push({
      key: 'child_risk',
      label: 'บุตรหลุด/ไม่ได้เรียน',
      tone: 'rose',
    });
  }
  const isLinkedHousehold = Boolean(
    record.hasHouseholdLink && record.linkedLearnerId
  );
  if (isLinkedHousehold) {
    specialBadges.push({
      key: 'linked',
      label: 'เชื่อมโยงคู่ครัวเรือน',
      tone: 'sky',
    });
  }
  const isFinancialDeficit =
    (record.householdMonthlyExpense > record.householdMonthlyIncome &&
      record.householdMonthlyExpense > 0) ||
    record.householdDebt > 0;
  if (isFinancialDeficit) {
    specialBadges.push({
      key: 'debt_deficit',
      label:
        record.householdMonthlyExpense > record.householdMonthlyIncome
          ? 'รายจ่ายสูงกว่ารายได้'
          : 'มีหนี้สินครัวเรือน',
      tone: 'peach',
    });
  }

  return {
    anomalies,
    onePlanFilledCount,
    hasCareerPlan,
    missingItems,
    isIncomplete,
    specialBadges,
    isFinancialDeficit,
    isDisabilityOrDependent: isDisabled || record.hasDependents,
    isOutOfSchoolYouth,
    hasChildOutOrRisk,
    isLinkedHousehold,
  };
}

export function matchesSpecialDataFilter(
  info: RecordHighlightInfo,
  filter: SpecialDataFilter
): boolean {
  switch (filter) {
    case 'ALL':
      return true;
    case 'INCOMPLETE_ANY':
      return info.isIncomplete;
    case 'INCOMPLETE_ONEPLAN':
      return info.onePlanFilledCount < 7;
    case 'NO_CAREER_PLAN':
      return !info.hasCareerPlan;
    case 'DISABILITY_OR_DEPENDENT':
      return info.isDisabilityOrDependent;
    case 'OUT_OF_SCHOOL_YOUTH':
      return info.isOutOfSchoolYouth;
    case 'CHILDREN_OUT_OR_RISK':
      return info.hasChildOutOrRisk;
    case 'LINKED_HOUSEHOLD':
      return info.isLinkedHousehold;
    case 'FINANCIAL_DEFICIT':
      return info.isFinancialDeficit;
    default:
      return true;
  }
}

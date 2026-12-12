/**
 * Security Rules Verification Spec ("Dirty Dozen" Payload Tests)
 * Run against Firebase Local Emulator Suite when available.
 */
import assert from 'node:assert/strict';

export const WORKSPACE_ID = 'sadao-oneplan-2569';

export function buildValidSurveyPayload(uid: string, surveyId = 'survey-001', serverTime: unknown = new Date()) {
  return {
    id: surveyId,
    workspaceId: WORKSPACE_ID,
    createdAt: serverTime,
    updatedAt: serverTime,
    createdByUid: uid,
    createdByEmail: 'staff@example.com',
    updatedByUid: uid,
    updatedByEmail: 'staff@example.com',
    deleted: false,
    syncStatus: 'local_only',
    operationalUnit: 'ทม.สะเดา',
    targetGroup: 'general_underprivileged',
    fullName: 'สมหญิง ใจดี',
    readinessLevel: 'พร้อม',
    vulnerabilities: ['รายได้น้อย/ยากจน'],
    profile: {
      titlePrefix: 'นาง',
      customTitlePrefix: '',
      hasNationalId: true,
      nationalId: '1909900112233',
      govCardType: '',
      gender: 'หญิง',
      birthDateUnknown: false,
      birthDate: '12/05/2525',
      age: 44,
      phone: '0812345678',
      educationLevel: 'ประถมศึกษา',
      maritalStatus: 'สมรส/อยู่ด้วยกัน',
      address: {
        houseNo: '12/3',
        moo: '2',
        soi: '',
        road: '',
        subDistrict: 'สะเดา',
        district: 'สะเดา',
        province: 'สงขลา',
        postalCode: '90120',
      },
      emergencyContact: {
        name: 'สมชาย ใจดี',
        phone: '0898765432',
        relationship: 'ญาติ',
        relationshipOther: '',
      },
      housingType: 'บ้านของตนเอง/เจ้าของบ้าน',
      housingTypeOther: '',
      learnerCharacteristic: 'แรงงานนอกระบบ',
      learnerDisabilityType: '',
      learnerDisabilityOther: '',
      learnerCharacteristicDetail: '',
    },
    household: {
      hasChildren: false,
      children: [],
      householdMemberCount: 3,
      hasMainOccupation: true,
      mainOccupation: 'รับจ้าง',
      mainOccupationCategory: 'บริการ',
      hasSecondaryOccupation: false,
      secondaryOccupation: '',
      learnerMonthlyIncome: 3000,
      learnerIncomeSourceDetail: '',
      learnerMonthlyExpense: 2500,
      learnerExpenseDetail: '',
      learnerDebt: 0,
      learnerDebtDetail: '',
      learnerHasSavings: false,
      learnerSavingsAmount: 0,
      householdMonthlyIncome: 7000,
      householdIncomeSourceDetail: '',
      householdMonthlyExpense: 6000,
      householdExpenseDetail: '',
      householdDebt: 0,
      householdDebtDetail: '',
      receivedAid2569: false,
      aidTypes: [],
      aidOther: '',
      hasDependents: false,
      dependentTypes: [],
    },
    onePlan: {
      finance: { currentSituation: '', developmentNeed: '', partners: [] },
      health: { currentSituation: '', developmentNeed: '', partners: [] },
      education: { currentSituation: '', developmentNeed: '', partners: [] },
      housing: { currentSituation: '', developmentNeed: '', partners: [] },
      welfare: { currentSituation: '', developmentNeed: '', partners: [] },
      occupationIncome: { currentSituation: '', developmentNeed: '', partners: [] },
      communitySocial: { currentSituation: '', developmentNeed: '', partners: [] },
    },
    support: {
      surveyedBy: 'เจ้าหน้าที่ทดสอบ',
      vulnerabilityNarrative: 'รายละเอียดทดสอบ',
      interestedOccupationCategory: 'ค้าขาย',
      interestedOccupationDetail: '',
      careerDevelopmentNeeds: [],
      mentorName: 'พี่เลี้ยง ก.',
      partnerAgency: '',
    },
    careerPlan: {
      desiredOccupations: [
        {
          id: '1. กลุ่มอาชีพเกษตรกรรมและการเพาะปลูก::ปลูกผักสวนครัว / ผักปลอดสาร',
          category: '1. กลุ่มอาชีพเกษตรกรรมและการเพาะปลูก',
          item: 'ปลูกผักสวนครัว / ผักปลอดสาร',
          detail: 'ปลูกผักบุ้งและคะน้าข้างบ้าน',
        },
      ],
      existingCapitals: [],
      developmentNeeds: [],
      businessGoalSummary: '',
    },
    hasHouseholdLink: false,
    linkedLearnerId: '',
    householdLinkRelation: '',
  };
}

export const dirtyDozenPayloads = [
  {
    name: '1. Unauthenticated read/write',
    auth: null,
    payload: buildValidSurveyPayload('anon'),
  },
  {
    name: '2. Unverified email user',
    auth: { uid: 'u1', email_verified: false },
    payload: buildValidSurveyPayload('u1'),
  },
  {
    name: '3. Spoofed createdByUid',
    auth: { uid: 'u1', email_verified: true },
    payload: buildValidSurveyPayload('u2'),
  },
  {
    name: '4. Client-forged timestamp string',
    auth: { uid: 'u1', email_verified: true },
    payload: buildValidSurveyPayload('u1', 'survey-001', '2020-01-01T00:00:00Z'),
  },
  {
    name: '5. Update mutating createdAt',
    auth: { uid: 'u1', email_verified: true },
    patch: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    name: '6. Update mutating createdByUid',
    auth: { uid: 'u1', email_verified: true },
    patch: { createdByUid: 'hijacker' },
  },
  {
    name: '7. Shadow field injection',
    auth: { uid: 'u1', email_verified: true },
    payload: { ...buildValidSurveyPayload('u1'), isAdmin: true },
  },
  {
    name: '8. Invalid document ID / mismatch',
    auth: { uid: 'u1', email_verified: true },
    docId: 'bad$$id',
    payload: buildValidSurveyPayload('u1', 'survey-001'),
  },
  {
    name: '9. Wrong workspaceId',
    auth: { uid: 'u1', email_verified: true },
    payload: { ...buildValidSurveyPayload('u1'), workspaceId: 'evil-ws' },
  },
  {
    name: '10. Vulnerability array limit > 3',
    auth: { uid: 'u1', email_verified: true },
    payload: {
      ...buildValidSurveyPayload('u1'),
      vulnerabilities: ['a', 'b', 'c', 'd'],
    },
  },
  {
    name: '11. Oversized fullName > 150 chars',
    auth: { uid: 'u1', email_verified: true },
    payload: {
      ...buildValidSurveyPayload('u1'),
      fullName: 'x'.repeat(200),
    },
  },
  {
    name: '12. Unscoped list query without workspaceId filter',
    auth: { uid: 'u1', email_verified: true },
    query: 'collection("surveys") without where("workspaceId", "==", "sadao-oneplan-2569")',
  },
];

assert.equal(dirtyDozenPayloads.length, 12);

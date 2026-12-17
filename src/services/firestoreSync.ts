import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CareerPlanData,
  CareerPlanItemSelection,
  ChildSituation,
  ONE_PLAN_ASPECT_META,
  OnePlan7Aspects,
  OnePlanAspectItem,
  StaffDirectory,
  SurveyRecord,
  createEmptySurvey,
  makeCareerSelectionId,
  normalizeCareerPlan,
  normalizeStaffDirectory,
} from '../types/survey';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
} from './firebaseClient';

export const WORKSPACE_ID = 'sadao-oneplan-2569';
export const SURVEYS_COLLECTION = 'surveys';
export const WORKSPACE_SETTINGS_COLLECTION = 'workspace_settings';

function clipStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback = 0): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clipStrArray(val: unknown, maxItems: number, maxLen = 200): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.slice(0, maxLen))
    .slice(0, maxItems);
}

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned || crypto.randomUUID();
}

function sanitizeChild(rawChild: unknown, idx: number): ChildSituation {
  const c = (rawChild && typeof rawChild === 'object' ? rawChild : {}) as Partial<ChildSituation>;
  return {
    id: sanitizeId(typeof c.id === 'string' && c.id ? c.id : `child-${idx + 1}`),
    childOrder: clampNum(c.childOrder, 1, 30, idx + 1),
    gender: c.gender === 'ชาย' || c.gender === 'หญิง' ? c.gender : 'ไม่ระบุ',
    age:
      c.age === '' || c.age === null || c.age === undefined
        ? ''
        : clampNum(c.age, 0, 130, 0),
    ageGroup: c.ageGroup || '6-12 ปี',
    educationStatus: c.educationStatus || 'กำลังศึกษา',
    educationLevelDetail: clipStr(c.educationLevelDetail, 100),
    situation: clipStr(c.situation, 500),
    needsSupport: clipStr(c.needsSupport, 500),
  };
}

function sanitizeAspectItem(item: Partial<OnePlanAspectItem> | undefined): OnePlanAspectItem {
  return {
    currentSituation: clipStr(item?.currentSituation, 2000),
    developmentNeed: clipStr(item?.developmentNeed, 2000),
    partners: clipStrArray(item?.partners, 30, 200),
  };
}

function sanitizeOnePlan(plan: Partial<OnePlan7Aspects> | undefined): OnePlan7Aspects {
  return {
    finance: sanitizeAspectItem(plan?.finance),
    health: sanitizeAspectItem(plan?.health),
    education: sanitizeAspectItem(plan?.education),
    housing: sanitizeAspectItem(plan?.housing),
    welfare: sanitizeAspectItem(plan?.welfare),
    occupationIncome: sanitizeAspectItem(plan?.occupationIncome),
    communitySocial: sanitizeAspectItem(plan?.communitySocial),
  };
}

function sanitizeCareerSelections(
  list: unknown,
  maxItems: number
): CareerPlanItemSelection[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (item): item is Partial<CareerPlanItemSelection> =>
        Boolean(item && typeof item === 'object')
    )
    .slice(0, maxItems)
    .map((x) => {
      const category = clipStr(x.category, 160);
      const item = clipStr(x.item, 160);
      return {
        id: clipStr(x.id, 320) || makeCareerSelectionId(category, item),
        category,
        item,
        detail: clipStr(x.detail, 500),
      };
    })
    .filter((x) => x.category && x.item);
}

function sanitizeCareerPlan(raw: Partial<CareerPlanData> | undefined): CareerPlanData {
  return {
    desiredOccupations: sanitizeCareerSelections(raw?.desiredOccupations, 60),
    existingCapitals: sanitizeCareerSelections(raw?.existingCapitals, 40),
    developmentNeeds: sanitizeCareerSelections(raw?.developmentNeeds, 45),
    businessGoalSummary: clipStr(raw?.businessGoalSummary, 2000),
  };
}

function buildMutableSurveyFields(record: SurveyRecord, uid: string, email: string) {
  const safeId = sanitizeId(record.id);
  const validUnit =
    record.operationalUnit === 'ทม.ปาดังเบซาร์' ||
    record.operationalUnit === 'ทม.สะเดา' ||
    record.operationalUnit === 'อบต.ปริก' ||
    record.operationalUnit === 'อบต.สำนักแต้ว'
      ? record.operationalUnit
      : 'ทม.สะเดา';

  const validTarget =
    record.targetGroup === 'general_underprivileged' ||
    record.targetGroup === 'eef_scholarship_household'
      ? record.targetGroup
      : 'general_underprivileged';

  const validPrefix =
    record.titlePrefix === 'นาย' ||
    record.titlePrefix === 'นาง' ||
    record.titlePrefix === 'นางสาว' ||
    record.titlePrefix === 'อื่นๆ'
      ? record.titlePrefix
      : 'นาง';

  const validGender =
    record.gender === 'ชาย' ||
    record.gender === 'หญิง' ||
    record.gender === 'ไม่ระบุ'
      ? record.gender
      : 'หญิง';

  const validReadiness =
    record.readinessLevel === 'ไม่พร้อม' ||
    record.readinessLevel === 'พร้อม' ||
    record.readinessLevel === 'ยกระดับ'
      ? record.readinessLevel
      : 'พร้อม';

  const validSyncStatus =
    record.syncStatus === 'synced' ||
    record.syncStatus === 'pending' ||
    record.syncStatus === 'local_only' ||
    record.syncStatus === 'error'
      ? record.syncStatus
      : 'local_only';

  const rawPhoto = typeof record.photoDataUrl === 'string' ? record.photoDataUrl.trim() : '';
  const safePhoto =
    rawPhoto === '' ||
    (rawPhoto.length <= 290000 &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(rawPhoto))
      ? rawPhoto
      : '';

  const base: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
    updatedByUid: clipStr(uid, 128),
    updatedByEmail: clipStr(email, 150),
    deleted: Boolean(record.deleted),
    syncStatus: validSyncStatus,
    operationalUnit: validUnit,
    targetGroup: validTarget,
    fullName: clipStr(record.fullName, 150),
    photoDataUrl: safePhoto,
    readinessLevel: validReadiness,
    vulnerabilities: clipStrArray(record.vulnerabilities, 3, 120),
    profile: {
      titlePrefix: validPrefix,
      customTitlePrefix: clipStr(record.customTitlePrefix, 40),
      hasNationalId: Boolean(record.hasNationalId),
      nationalId: clipStr(record.nationalId, 20),
      govCardType: clipStr(record.govCardType, 100),
      gender: validGender,
      birthDateUnknown: Boolean(record.birthDateUnknown),
      birthDate: clipStr(record.birthDate, 20),
      age:
        record.age === '' || record.age === null || record.age === undefined
          ? ''
          : clampNum(record.age, 0, 130, 0),
      phone: clipStr(record.phone, 30),
      educationLevel: clipStr(record.educationLevel, 80),
      maritalStatus: clipStr(record.maritalStatus, 50),
      address: {
        houseNo: clipStr(record.address?.houseNo, 60),
        moo: clipStr(record.address?.moo, 20),
        soi: clipStr(record.address?.soi, 80),
        road: clipStr(record.address?.road, 80),
        subDistrict: clipStr(record.address?.subDistrict, 80),
        district: clipStr(record.address?.district, 80),
        province: clipStr(record.address?.province, 80),
        postalCode: clipStr(record.address?.postalCode, 10),
      },
      emergencyContact: {
        name: clipStr(record.emergencyContact?.name, 150),
        phone: clipStr(record.emergencyContact?.phone, 30),
        relationship: clipStr(record.emergencyContact?.relationship, 50),
        relationshipOther: clipStr(record.emergencyContact?.relationshipOther, 80),
      },
      housingType: clipStr(record.housingType, 120),
      housingTypeOther: clipStr(record.housingTypeOther, 200),
      learnerCharacteristic: clipStr(record.learnerCharacteristic, 120),
      learnerDisabilityType: clipStr(record.learnerDisabilityType, 80),
      learnerDisabilityOther: clipStr(record.learnerDisabilityOther, 150),
      learnerCharacteristicDetail: clipStr(record.learnerCharacteristicDetail, 300),
    },
    household: {
      hasChildren: Boolean(record.hasChildren),
      children: (Array.isArray(record.children) ? record.children : [])
        .slice(0, 30)
        .map((c, idx) => sanitizeChild(c, idx)),
      householdMemberCount: clampNum(record.householdMemberCount, 1, 50, 1),
      hasMainOccupation: Boolean(record.hasMainOccupation),
      mainOccupation: clipStr(record.mainOccupation, 150),
      mainOccupationCategory: clipStr(record.mainOccupationCategory, 40),
      hasSecondaryOccupation: Boolean(record.hasSecondaryOccupation),
      secondaryOccupation: clipStr(record.secondaryOccupation, 150),
      learnerMonthlyIncome: clampNum(record.learnerMonthlyIncome, 0, 10000000, 0),
      learnerIncomeSourceDetail: clipStr(record.learnerIncomeSourceDetail, 300),
      learnerMonthlyExpense: clampNum(record.learnerMonthlyExpense, 0, 10000000, 0),
      learnerExpenseDetail: clipStr(record.learnerExpenseDetail, 300),
      learnerDebt: clampNum(record.learnerDebt, 0, 100000000, 0),
      learnerDebtDetail: clipStr(record.learnerDebtDetail, 300),
      learnerHasSavings: Boolean(record.learnerHasSavings),
      learnerSavingsAmount: clampNum(record.learnerSavingsAmount, 0, 100000000, 0),
      householdMonthlyIncome: clampNum(record.householdMonthlyIncome, 0, 50000000, 0),
      householdIncomeSourceDetail: clipStr(record.householdIncomeSourceDetail, 300),
      householdMonthlyExpense: clampNum(record.householdMonthlyExpense, 0, 50000000, 0),
      householdExpenseDetail: clipStr(record.householdExpenseDetail, 300),
      householdDebt: clampNum(record.householdDebt, 0, 200000000, 0),
      householdDebtDetail: clipStr(record.householdDebtDetail, 300),
      receivedAid2569: Boolean(record.receivedAid2569),
      aidTypes: clipStrArray(record.aidTypes, 20, 120),
      aidOther: clipStr(record.aidOther, 300),
      hasDependents: Boolean(record.hasDependents),
      dependentTypes: clipStrArray(record.dependentTypes, 10, 150),
    },
    onePlan: sanitizeOnePlan(record.onePlan),
    support: {
      surveyedBy: clipStr(record.surveyedBy, 150),
      vulnerabilityNarrative: clipStr(record.vulnerabilityNarrative, 2000),
      interestedOccupationCategory: clipStr(record.interestedOccupationCategory, 40),
      interestedOccupationDetail: clipStr(record.interestedOccupationDetail, 300),
      careerDevelopmentNeeds: clipStrArray(record.careerDevelopmentNeeds, 10, 150),
      mentorName: clipStr(record.mentorName, 150),
      partnerAgency: clipStr(record.partnerAgency, 1000),
    },
    careerPlan: sanitizeCareerPlan(record.careerPlan),
    hasHouseholdLink: Boolean(record.hasHouseholdLink && record.linkedLearnerId),
    linkedLearnerId:
      record.hasHouseholdLink && record.linkedLearnerId
        ? clipStr(record.linkedLearnerId, 128)
        : '',
    householdLinkRelation:
      record.hasHouseholdLink && record.linkedLearnerId
        ? clipStr(record.householdLinkRelation, 60)
        : '',
  };

  if (typeof record.lastSyncedAt === 'string' && record.lastSyncedAt.trim()) {
    base.lastSyncedAt = clipStr(record.lastSyncedAt, 64);
  }
  if (typeof record.syncError === 'string' && record.syncError.trim()) {
    base.syncError = clipStr(record.syncError, 500);
  }

  return { safeId, fields: base };
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (
    val &&
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

function fromFirestoreData(id: string, data: Record<string, unknown>): SurveyRecord {
  const empty = createEmptySurvey();
  const profile = (data.profile as Record<string, unknown>) || {};
  const household = (data.household as Record<string, unknown>) || {};
  const support = (data.support as Record<string, unknown>) || {};

  const rawOnePlan = (data.onePlan as Partial<OnePlan7Aspects>) || {};
  const mergedOnePlan: OnePlan7Aspects = { ...empty.onePlan };
  ONE_PLAN_ASPECT_META.forEach((m) => {
    mergedOnePlan[m.key] = sanitizeAspectItem(rawOnePlan[m.key]);
  });

  const addrRaw =
    (profile.address as Partial<SurveyRecord['address']>) ||
    (data.address as Partial<SurveyRecord['address']>) ||
    {};
  const ecRaw =
    (profile.emergencyContact as Partial<SurveyRecord['emergencyContact']>) ||
    (data.emergencyContact as Partial<SurveyRecord['emergencyContact']>) ||
    {};

  const childrenRaw = household.children ?? data.children;
  const aidRaw = household.aidTypes ?? data.aidTypes;
  const depRaw = household.dependentTypes ?? data.dependentTypes;
  const vulnRaw = data.vulnerabilities;
  const careerRaw = support.careerDevelopmentNeeds ?? data.careerDevelopmentNeeds;

  return {
    ...empty,
    ...(data as unknown as Partial<SurveyRecord>),
    ...(profile as unknown as Partial<SurveyRecord>),
    ...(household as unknown as Partial<SurveyRecord>),
    ...(support as unknown as Partial<SurveyRecord>),
    id,
    photoDataUrl: typeof data.photoDataUrl === 'string' ? data.photoDataUrl : '',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    address: {
      ...empty.address,
      ...addrRaw,
    },
    emergencyContact: {
      ...empty.emergencyContact,
      ...ecRaw,
    },
    children: Array.isArray(childrenRaw) ? (childrenRaw as ChildSituation[]) : [],
    aidTypes: Array.isArray(aidRaw) ? (aidRaw as string[]) : [],
    dependentTypes: Array.isArray(depRaw) ? (depRaw as string[]) : [],
    vulnerabilities: Array.isArray(vulnRaw) ? (vulnRaw as string[]) : [],
    careerDevelopmentNeeds: Array.isArray(careerRaw) ? (careerRaw as string[]) : [],
    onePlan: mergedOnePlan,
    careerPlan: normalizeCareerPlan(data.careerPlan as Partial<CareerPlanData> | undefined),
    hasHouseholdLink: Boolean(data.hasHouseholdLink && data.linkedLearnerId),
    linkedLearnerId: typeof data.linkedLearnerId === 'string' ? data.linkedLearnerId : '',
    householdLinkRelation:
      typeof data.householdLinkRelation === 'string' ? data.householdLinkRelation : '',
  };
}

export function subscribeSharedSurveys(
  onData: (records: SurveyRecord[]) => void,
  onPermissionOrSyncError?: (err: Error) => void
): () => void {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return () => {};
  }

  const liveQuery = query(
    collection(db, SURVEYS_COLLECTION),
    where('workspaceId', '==', WORKSPACE_ID),
    limit(500)
  );

  return onSnapshot(
    liveQuery,
    (snapshot) => {
      const list = snapshot.docs.map((docSnap) =>
        fromFirestoreData(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      list.sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      onData(list);
    },
    (error) => {
      if (onPermissionOrSyncError) {
        try {
          handleFirestoreError(error, OperationType.LIST, SURVEYS_COLLECTION);
        } catch (wrapped) {
          onPermissionOrSyncError(
            wrapped instanceof Error ? wrapped : new Error(String(wrapped))
          );
        }
      } else {
        handleFirestoreError(error, OperationType.LIST, SURVEYS_COLLECTION);
      }
    }
  );
}

export async function upsertSurveyInFirestore(record: SurveyRecord): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const { safeId, fields } = buildMutableSurveyFields(
    record,
    user.uid,
    user.email || ''
  );
  const path = `${SURVEYS_COLLECTION}/${safeId}`;
  const docRef = doc(db, SURVEYS_COLLECTION, safeId);

  let existsInCloud = false;
  try {
    const existingSnap = await getDoc(docRef);
    existsInCloud = existingSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (!existsInCloud) {
    try {
      await setDoc(docRef, {
        ...fields,
        id: safeId,
        workspaceId: WORKSPACE_ID,
        createdByUid: clipStr(user.uid, 128),
        createdByEmail: clipStr(user.email || '', 150),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(docRef, fields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function hardDeleteSurveyInFirestore(surveyId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const safeId = sanitizeId(surveyId);
  const path = `${SURVEYS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, SURVEYS_COLLECTION, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSheetSyncStatusInFirestore(
  syncedRecords: SurveyRecord[],
  cloudRecords: SurveyRecord[]
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const cloudById = new Map(cloudRecords.map((r) => [r.id, r]));
  const missingInCloud = syncedRecords.filter((rec) => !cloudById.has(rec.id));
  const changed = syncedRecords.filter((rec) => {
    const cloud = cloudById.get(rec.id);
    if (!cloud) return false;
    return (
      cloud.syncStatus !== rec.syncStatus ||
      (cloud.lastSyncedAt || '') !== (rec.lastSyncedAt || '')
    );
  });

  if (missingInCloud.length > 0) {
    await Promise.all(missingInCloud.map((rec) => upsertSurveyInFirestore(rec)));
  }

  if (changed.length === 0) return;

  for (let i = 0; i < changed.length; i += 400) {
    const chunk = changed.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((rec) => {
      const safeId = sanitizeId(rec.id);
      const ref = doc(db, SURVEYS_COLLECTION, safeId);
      const patch: Record<string, unknown> = {
        syncStatus: rec.syncStatus,
        updatedAt: serverTimestamp(),
        updatedByUid: clipStr(user.uid, 128),
        updatedByEmail: clipStr(user.email || '', 150),
      };
      if (rec.lastSyncedAt) {
        patch.lastSyncedAt = clipStr(rec.lastSyncedAt, 64);
      }
      if (rec.syncError) {
        patch.syncError = clipStr(rec.syncError, 500);
      }
      batch.update(ref, patch);
    });
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, SURVEYS_COLLECTION);
    }
  }
}

export function mergeCloudAndLocalRecords(
  cloudRecords: SurveyRecord[],
  localRecords: SurveyRecord[]
): {
  merged: SurveyRecord[];
  localUnsyncedToPush: SurveyRecord[];
} {
  const byId = new Map<string, SurveyRecord>();
  const cloudById = new Map<string, SurveyRecord>();
  const localUnsyncedToPush: SurveyRecord[] = [];

  cloudRecords.forEach((c) => {
    cloudById.set(c.id, c);
    byId.set(c.id, c);
  });

  localRecords.forEach((local) => {
    const cloud = cloudById.get(local.id);
    if (!cloud) {
      if (!local.deleted) {
        byId.set(local.id, local);
        localUnsyncedToPush.push(local);
      }
      return;
    }

    const localMs = new Date(local.updatedAt).getTime() || 0;
    const cloudMs = new Date(cloud.updatedAt).getTime() || 0;
    if (localMs > cloudMs + 2000 && local.syncStatus === 'pending') {
      byId.set(local.id, local);
      localUnsyncedToPush.push(local);
    }
  });

  const merged = Array.from(byId.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  return { merged, localUnsyncedToPush };
}

export function subscribeStaffDirectory(
  onData: (directory: StaffDirectory) => void,
  onError?: (err: Error) => void
): () => void {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return () => {};
  }

  const docRef = doc(db, WORKSPACE_SETTINGS_COLLECTION, WORKSPACE_ID);
  const path = `${WORKSPACE_SETTINGS_COLLECTION}/${WORKSPACE_ID}`;

  return onSnapshot(
    docRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Record<string, unknown>;
      onData(
        normalizeStaffDirectory({
          mentorsByUnit: data.mentorsByUnit as StaffDirectory['mentorsByUnit'],
          surveyors: data.surveyors as string[],
        })
      );
    },
    (error) => {
      if (onError) {
        try {
          handleFirestoreError(error, OperationType.GET, path);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      } else {
        handleFirestoreError(error, OperationType.GET, path);
      }
    }
  );
}

export async function saveStaffDirectoryInFirestore(
  directory: StaffDirectory
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const normalized = normalizeStaffDirectory(directory);
  const path = `${WORKSPACE_SETTINGS_COLLECTION}/${WORKSPACE_ID}`;
  const docRef = doc(db, WORKSPACE_SETTINGS_COLLECTION, WORKSPACE_ID);

  let existsInCloud = false;
  try {
    const snap = await getDoc(docRef);
    existsInCloud = snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  const mutableFields = {
    updatedAt: serverTimestamp(),
    updatedByUid: clipStr(user.uid, 128),
    updatedByEmail: clipStr(user.email || '', 150),
    mentorsByUnit: normalized.mentorsByUnit,
    surveyors: normalized.surveyors,
  };

  if (!existsInCloud) {
    try {
      await setDoc(docRef, {
        workspaceId: WORKSPACE_ID,
        ...mutableFields,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  } else {
    try {
      await updateDoc(docRef, mutableFields);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}


import { OperationalUnit, SurveyRecord } from '../types/survey';

export interface HouseholdUnit {
  householdKey: string;
  isLinkedPair: boolean;
  memberA: SurveyRecord;
  memberB: SurveyRecord | null;
  relationLabel: string;
  operationalUnit: OperationalUnit;
  householdMemberCount: number;
  householdMonthlyIncome: number;
  combinedLearnerMonthlyIncome: number;
  householdMonthlyExpense: number;
  householdDebt: number;
  vulnerabilities: string[];
  hasDependents: boolean;
  dependentTypes: string[];
  latestUpdatedAt: string;
}

export const HOUSEHOLD_LINK_RELATIONS: string[] = [
  'คู่สมรส',
  'บิดา/มารดา - บุตร',
  'พี่ - น้อง',
  'ปู่ย่าตายาย - หลาน',
  'ญาติร่วมครัวเรือน',
  'อื่นๆ',
];

export function formatLearnerFullName(rec: SurveyRecord): string {
  const prefix =
    rec.titlePrefix === 'อื่นๆ' ? rec.customTitlePrefix : rec.titlePrefix;
  return `${prefix} ${rec.fullName || '(ไม่ระบุชื่อ)'}`.trim();
}

export function getPairedPartner(
  record: SurveyRecord,
  allRecords: SurveyRecord[]
): SurveyRecord | null {
  const active = allRecords.filter((r) => !r.deleted && r.id !== record.id);
  if (record.hasHouseholdLink && record.linkedLearnerId) {
    const target = active.find((r) => r.id === record.linkedLearnerId);
    if (target) return target;
  }
  const reverse = active.find(
    (r) => r.hasHouseholdLink && r.linkedLearnerId === record.id
  );
  return reverse || null;
}

/**
 * Returns the third-party partner if `candidate` is already paired with
 * someone other than `currentId` (enforces max 2 learners per household).
 */
export function getExistingThirdPartyPartner(
  candidate: SurveyRecord,
  currentId: string,
  allRecords: SurveyRecord[]
): SurveyRecord | null {
  const active = allRecords.filter((r) => !r.deleted);
  if (
    candidate.hasHouseholdLink &&
    candidate.linkedLearnerId &&
    candidate.linkedLearnerId !== currentId &&
    candidate.linkedLearnerId !== candidate.id
  ) {
    const p = active.find((r) => r.id === candidate.linkedLearnerId);
    if (p) return p;
  }
  const reverse = active.find(
    (r) =>
      r.id !== candidate.id &&
      r.id !== currentId &&
      r.hasHouseholdLink &&
      r.linkedLearnerId === candidate.id
  );
  return reverse || null;
}

export function buildHouseholdUnits(records: SurveyRecord[]): HouseholdUnit[] {
  const active = records.filter((r) => !r.deleted);
  const byId = new Map(active.map((r) => [r.id, r]));
  const visited = new Set<string>();
  const units: HouseholdUnit[] = [];

  // Pass 1: pair mutual links first, then one-sided links cleanly
  const sorted = [...active].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  for (const rec of sorted) {
    if (visited.has(rec.id)) continue;

    let partner: SurveyRecord | null = null;
    if (
      rec.hasHouseholdLink &&
      rec.linkedLearnerId &&
      rec.linkedLearnerId !== rec.id
    ) {
      const candidate = byId.get(rec.linkedLearnerId);
      if (candidate && !visited.has(candidate.id)) {
        partner = candidate;
      }
    }

    if (!partner) {
      const reverseCandidate = sorted.find(
        (other) =>
          other.id !== rec.id &&
          !visited.has(other.id) &&
          other.hasHouseholdLink &&
          other.linkedLearnerId === rec.id
      );
      if (reverseCandidate) {
        partner = reverseCandidate;
      }
    }

    visited.add(rec.id);
    if (partner) {
      visited.add(partner.id);
    }

    const householdKey = partner
      ? [rec.id, partner.id].sort().join('__')
      : rec.id;

    const vulnSet = new Set<string>([
      ...rec.vulnerabilities,
      ...(partner ? partner.vulnerabilities : []),
    ]);
    const depSet = new Set<string>([
      ...(rec.hasDependents ? rec.dependentTypes || [] : []),
      ...(partner && partner.hasDependents ? partner.dependentTypes || [] : []),
    ]);

    const latestMs = Math.max(
      new Date(rec.updatedAt).getTime() || 0,
      partner ? new Date(partner.updatedAt).getTime() || 0 : 0
    );

    units.push({
      householdKey,
      isLinkedPair: Boolean(partner),
      memberA: rec,
      memberB: partner,
      relationLabel:
        rec.householdLinkRelation || partner?.householdLinkRelation || '',
      operationalUnit: rec.operationalUnit,
      householdMemberCount: Math.max(
        rec.householdMemberCount || 1,
        partner ? partner.householdMemberCount || 1 : 0
      ),
      householdMonthlyIncome: Math.max(
        rec.householdMonthlyIncome || 0,
        partner ? partner.householdMonthlyIncome || 0 : 0
      ),
      combinedLearnerMonthlyIncome:
        (rec.learnerMonthlyIncome || 0) +
        (partner ? partner.learnerMonthlyIncome || 0 : 0),
      householdMonthlyExpense: Math.max(
        rec.householdMonthlyExpense || 0,
        partner ? partner.householdMonthlyExpense || 0 : 0
      ),
      householdDebt: Math.max(
        rec.householdDebt || 0,
        partner ? partner.householdDebt || 0 : 0
      ),
      vulnerabilities: Array.from(vulnSet),
      hasDependents: rec.hasDependents || Boolean(partner?.hasDependents),
      dependentTypes: Array.from(depSet),
      latestUpdatedAt: new Date(latestMs || Date.now()).toISOString(),
    });
  }

  return units;
}

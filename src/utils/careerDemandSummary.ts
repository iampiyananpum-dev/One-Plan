import {
  CAREER_DEVELOPMENT_NEED_GROUPS,
  CAREER_OCCUPATION_GROUPS,
  CareerPlanCatalogGroup,
  CareerPlanData,
  CareerPlanItemSelection,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';
import { buildHouseholdUnits } from './householdGrouping';

export interface CareerItemCount {
  category: string;
  label: string;
  personCount: number;
  householdCount: number;
}

export interface CareerGroupCount {
  id: string;
  title: string;
  shortTitle: string;
  personCount: number;
  householdCount: number;
  items: CareerItemCount[];
}

export interface CareerDemandSummary {
  occupationGroups: CareerGroupCount[];
  developmentNeedGroups: CareerGroupCount[];
  topOccupations: CareerItemCount[];
  topNeeds: CareerItemCount[];
  desiredPersonCount: number;
  desiredHouseholdCount: number;
  totalOccupationSelections: number;
  needPersonCount: number;
  needHouseholdCount: number;
  totalNeedSelections: number;
  careerPlanPersonCount: number;
  careerPlanHouseholdCount: number;
}

function stripLeadingIndex(text: string): string {
  return text.replace(/^\d+\.\s*/, '').trim();
}

function aggregateCatalogGroups(
  records: SurveyRecord[],
  catalogGroups: CareerPlanCatalogGroup[],
  getHouseholdKey: (recordId: string) => string,
  pickSelections: (plan: CareerPlanData) => CareerPlanItemSelection[]
): {
  groups: CareerGroupCount[];
  topItems: CareerItemCount[];
  personCount: number;
  householdCount: number;
  totalSelections: number;
} {
  type ItemBucket = {
    category: string;
    label: string;
    personIds: Set<string>;
    householdKeys: Set<string>;
  };

  type GroupBucket = {
    id: string;
    title: string;
    personIds: Set<string>;
    householdKeys: Set<string>;
    itemMap: Map<string, ItemBucket>;
  };

  const groupMap = new Map<string, GroupBucket>();

  catalogGroups.forEach((g) => {
    const itemMap = new Map<string, ItemBucket>();
    g.items.forEach((it) => {
      itemMap.set(it.label, {
        category: g.title,
        label: it.label,
        personIds: new Set<string>(),
        householdKeys: new Set<string>(),
      });
    });
    groupMap.set(g.title, {
      id: g.id,
      title: g.title,
      personIds: new Set<string>(),
      householdKeys: new Set<string>(),
      itemMap,
    });
  });

  const overallPersons = new Set<string>();
  const overallHouseholds = new Set<string>();
  let totalSelections = 0;

  records.forEach((rec) => {
    const plan = normalizeCareerPlan(rec.careerPlan);
    const selections = pickSelections(plan);
    if (selections.length === 0) return;

    const hhKey = getHouseholdKey(rec.id);
    overallPersons.add(rec.id);
    overallHouseholds.add(hhKey);

    const seenInRecord = new Set<string>();
    selections.forEach((sel) => {
      const cat = sel.category.trim();
      const itemLabel = sel.item.trim();
      if (!cat || !itemLabel) return;

      const dedupKey = `${cat}::${itemLabel}`;
      if (seenInRecord.has(dedupKey)) return;
      seenInRecord.add(dedupKey);
      totalSelections += 1;

      let gBucket = groupMap.get(cat);
      if (!gBucket) {
        gBucket = {
          id: `extra-${cat}`,
          title: cat,
          personIds: new Set<string>(),
          householdKeys: new Set<string>(),
          itemMap: new Map<string, ItemBucket>(),
        };
        groupMap.set(cat, gBucket);
      }

      gBucket.personIds.add(rec.id);
      gBucket.householdKeys.add(hhKey);

      let iBucket = gBucket.itemMap.get(itemLabel);
      if (!iBucket) {
        iBucket = {
          category: cat,
          label: itemLabel,
          personIds: new Set<string>(),
          householdKeys: new Set<string>(),
        };
        gBucket.itemMap.set(itemLabel, iBucket);
      }

      iBucket.personIds.add(rec.id);
      iBucket.householdKeys.add(hhKey);
    });
  });

  const allItems: CareerItemCount[] = [];

  const groups: CareerGroupCount[] = Array.from(groupMap.values()).map((g) => {
    const items = Array.from(g.itemMap.values()).map((it) => {
      const counted: CareerItemCount = {
        category: it.category,
        label: it.label,
        personCount: it.personIds.size,
        householdCount: it.householdKeys.size,
      };
      if (counted.personCount > 0) {
        allItems.push(counted);
      }
      return counted;
    });
    return {
      id: g.id,
      title: g.title,
      shortTitle: stripLeadingIndex(g.title),
      personCount: g.personIds.size,
      householdCount: g.householdKeys.size,
      items,
    };
  });

  const topItems = allItems
    .sort(
      (a, b) =>
        b.personCount - a.personCount || b.householdCount - a.householdCount
    )
    .slice(0, 6);

  return {
    groups,
    topItems,
    personCount: overallPersons.size,
    householdCount: overallHouseholds.size,
    totalSelections,
  };
}

export function buildCareerDemandSummary(
  activeRecords: SurveyRecord[],
  allActiveRecords: SurveyRecord[]
): CareerDemandSummary {
  const householdUnits = buildHouseholdUnits(allActiveRecords);
  const recordToHouseholdKey = new Map<string, string>();
  householdUnits.forEach((unit) => {
    recordToHouseholdKey.set(unit.memberA.id, unit.householdKey);
    if (unit.memberB) {
      recordToHouseholdKey.set(unit.memberB.id, unit.householdKey);
    }
  });

  const getHouseholdKey = (recordId: string): string =>
    recordToHouseholdKey.get(recordId) || recordId;

  const occupationAgg = aggregateCatalogGroups(
    activeRecords,
    CAREER_OCCUPATION_GROUPS,
    getHouseholdKey,
    (plan) => plan.desiredOccupations
  );

  const needAgg = aggregateCatalogGroups(
    activeRecords,
    CAREER_DEVELOPMENT_NEED_GROUPS,
    getHouseholdKey,
    (plan) => plan.developmentNeeds
  );

  const anyPlanPersons = new Set<string>();
  const anyPlanHouseholds = new Set<string>();
  activeRecords.forEach((rec) => {
    const cp = normalizeCareerPlan(rec.careerPlan);
    if (
      cp.desiredOccupations.length > 0 ||
      cp.existingCapitals.length > 0 ||
      cp.developmentNeeds.length > 0
    ) {
      anyPlanPersons.add(rec.id);
      anyPlanHouseholds.add(getHouseholdKey(rec.id));
    }
  });

  return {
    occupationGroups: occupationAgg.groups,
    developmentNeedGroups: needAgg.groups,
    topOccupations: occupationAgg.topItems,
    topNeeds: needAgg.topItems,
    desiredPersonCount: occupationAgg.personCount,
    desiredHouseholdCount: occupationAgg.householdCount,
    totalOccupationSelections: occupationAgg.totalSelections,
    needPersonCount: needAgg.personCount,
    needHouseholdCount: needAgg.householdCount,
    totalNeedSelections: needAgg.totalSelections,
    careerPlanPersonCount: anyPlanPersons.size,
    careerPlanHouseholdCount: anyPlanHouseholds.size,
  };
}

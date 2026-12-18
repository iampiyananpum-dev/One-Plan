import React from 'react';
import {
  Anchor,
  BookOpen,
  Briefcase,
  Coins,
  Layers,
  Megaphone,
  Palette,
  ShoppingBag,
  Sprout,
  Wrench,
} from 'lucide-react';
import {
  OCCUPATION_CATEGORIES,
  OccupationCategory,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';

export type OccupationBasis = 'current' | 'interested';
export type IncomeBasis = 'learner' | 'household';

export const COMMUNITY_DIORAMA_SRC =
  '/src/assets/images/isometric_community_livelihoods_1797558692785.jpg';

export interface OccupationMetaItem {
  colorHex: string;
  cardBg: string;
  cardBorder: string;
  accentText: string;
  buttonBg: string;
  buttonHover: string;
  fallbackBg: string;
  imageSrc: string;
  imageAlt: string;
  dioramaLeft: string;
  dioramaTop: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const OCCUPATION_META: Record<OccupationCategory, OccupationMetaItem> = {
  เกษตรกรรม: {
    colorHex: '#2F855A',
    cardBg: 'bg-[#F3FAF5]',
    cardBorder: 'border-[#C7E2CF]',
    accentText: 'text-[#1B5E3A]',
    buttonBg: 'bg-[#2F855A]',
    buttonHover: 'hover:bg-[#246A47]',
    fallbackBg: 'from-[#DCF2E3] to-[#F3FAF5]',
    imageSrc: '/src/assets/images/isometric_occ_agriculture_1797558693866.jpg',
    imageAlt: 'ภาพประกอบสามมิติอาชีพเกษตรกรรม การเพาะปลูกพืชผักในชุมชน',
    dioramaLeft: '24%',
    dioramaTop: '19%',
    icon: Sprout,
  },
  ประมง: {
    colorHex: '#3B82C4',
    cardBg: 'bg-[#F1F8FD]',
    cardBorder: 'border-[#C5DFF4]',
    accentText: 'text-[#1E5385]',
    buttonBg: 'bg-[#3B82C4]',
    buttonHover: 'hover:bg-[#2D6BA3]',
    fallbackBg: 'from-[#D9EEFB] to-[#F1F8FD]',
    imageSrc: '/src/assets/images/isometric_occ_fishery_1797558694898.jpg',
    imageAlt: 'ภาพประกอบสามมิติอาชีพประมง ชาวประมงออกเรือและทอดแหริมน้ำ',
    dioramaLeft: '19%',
    dioramaTop: '72%',
    icon: Anchor,
  },
  ค้าขาย: {
    colorHex: '#D69422',
    cardBg: 'bg-[#FEF9EC]',
    cardBorder: 'border-[#F2DFB0]',
    accentText: 'text-[#87590B]',
    buttonBg: 'bg-[#C98515]',
    buttonHover: 'hover:bg-[#AA6F0F]',
    fallbackBg: 'from-[#FBF0CF] to-[#FEF9EC]',
    imageSrc: '/src/assets/images/isometric_occ_trade_1797558695260.jpg',
    imageAlt: 'ภาพประกอบสามมิติอาชีพค้าขาย แม่ค้าขายผลผลิตในตลาดชุมชน',
    dioramaLeft: '51%',
    dioramaTop: '33%',
    icon: ShoppingBag,
  },
  บริการ: {
    colorHex: '#7B5CC7',
    cardBg: 'bg-[#F6F3FD]',
    cardBorder: 'border-[#D9CEF3]',
    accentText: 'text-[#4E3591]',
    buttonBg: 'bg-[#6F4EC0]',
    buttonHover: 'hover:bg-[#5B3DA6]',
    fallbackBg: 'from-[#EAE3FA] to-[#F6F3FD]',
    imageSrc: '/src/assets/images/isometric_occ_service_1797558696021.jpg',
    imageAlt: 'ภาพประกอบสามมิติอาชีพบริการ ช่างซ่อมและงานรับจ้างทั่วไปในชุมชน',
    dioramaLeft: '77%',
    dioramaTop: '20%',
    icon: Wrench,
  },
  อื่นๆ: {
    colorHex: '#C9567E',
    cardBg: 'bg-[#FDF2F6]',
    cardBorder: 'border-[#F1C9D8]',
    accentText: 'text-[#8D284D]',
    buttonBg: 'bg-[#BD4972]',
    buttonHover: 'hover:bg-[#9E395D]',
    fallbackBg: 'from-[#FAE0EA] to-[#FDF2F6]',
    imageSrc: '/src/assets/images/isometric_occ_other_1797558696166.jpg',
    imageAlt: 'ภาพประกอบสามมิติอาชีพอื่นๆ งานฝีมือและหัตถกรรมพื้นบ้านในชุมชน',
    dioramaLeft: '78%',
    dioramaTop: '77%',
    icon: Palette,
  },
};

export interface SkillNeedDefinition {
  id: string;
  label: string;
  color: string;
  trackBg: string;
  iconBg: string;
  iconText: string;
  icon: React.ComponentType<{ className?: string }>;
  matchesRecord: (rec: SurveyRecord) => boolean;
}

function getRecordNeedTexts(rec: SurveyRecord): string[] {
  const plan = normalizeCareerPlan(rec.careerPlan);
  const texts: string[] = [...rec.careerDevelopmentNeeds];
  plan.developmentNeeds.forEach((item) => {
    texts.push(item.category, item.item, item.detail);
  });
  return texts.map((t) => t.toLowerCase());
}

export const SKILL_NEED_DEFINITIONS: SkillNeedDefinition[] = [
  {
    id: 'knowledge-skill',
    label: 'ความรู้และทักษะเพิ่มเติม',
    color: '#2F855A',
    trackBg: 'bg-[#E5F2E9]',
    iconBg: 'bg-[#E2F3E8]',
    iconText: 'text-[#1F6A43]',
    icon: BookOpen,
    matchesRecord: (rec) => {
      if (rec.careerDevelopmentNeeds.includes('ความรู้และทักษะเพิ่มเติม')) return true;
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('ความรู้และทักษะ') ||
          t.includes('เรียนรู้ทักษะ') ||
          t.includes('พัฒนาทักษะ') ||
          t.includes('อบรม') ||
          t.includes('ศึกษาดูงาน')
      );
    },
  },
  {
    id: 'product-processing',
    label: 'การแปรรูปผลิตภัณฑ์',
    color: '#46A080',
    trackBg: 'bg-[#E4F4EE]',
    iconBg: 'bg-[#E3F5EE]',
    iconText: 'text-[#1D6B52]',
    icon: Layers,
    matchesRecord: (rec) => {
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('แปรรูป') ||
          t.includes('พัฒนาผลิตภัณฑ์') ||
          t.includes('บรรจุภัณฑ์') ||
          t.includes('พัฒนาสูตร') ||
          t.includes('มาตรฐานสินค้า')
      );
    },
  },
  {
    id: 'online-marketing',
    label: 'การตลาดออนไลน์',
    color: '#D67D8D',
    trackBg: 'bg-[#FCEBEF]',
    iconBg: 'bg-[#FCE8ED]',
    iconText: 'text-[#9F3650]',
    icon: Megaphone,
    matchesRecord: (rec) => {
      if (
        rec.careerDevelopmentNeeds.includes(
          'การตลาด การเพิ่มมูลค่า และการสร้างรายได้'
        )
      ) {
        return true;
      }
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('ออนไลน์') ||
          t.includes('การตลาด') ||
          t.includes('ไลฟ์สด') ||
          t.includes('สร้างแบรนด์') ||
          t.includes('ช่องทางจำหน่าย')
      );
    },
  },
  {
    id: 'business-management',
    label: 'การบริหารจัดการธุรกิจ',
    color: '#D69422',
    trackBg: 'bg-[#FCF2DC]',
    iconBg: 'bg-[#FDF1D6]',
    iconText: 'text-[#8C5B0B]',
    icon: Briefcase,
    matchesRecord: (rec) => {
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('บริหารจัดการ') ||
          t.includes('ต้นทุนและกำไร') ||
          t.includes('กำหนดราคา') ||
          t.includes('บัญชีรายรับ') ||
          t.includes('วางแผนเริ่มต้น') ||
          t.includes('วางแผนการผลิต')
      );
    },
  },
  {
    id: 'tools-equipment',
    label: 'เครื่องมือและอุปกรณ์ประกอบอาชีพ',
    color: '#3B82C4',
    trackBg: 'bg-[#E5F0FB]',
    iconBg: 'bg-[#E2EFFB]',
    iconText: 'text-[#1F588D]',
    icon: Wrench,
    matchesRecord: (rec) => {
      if (rec.careerDevelopmentNeeds.includes('เครื่องมือและอุปกรณ์ประกอบอาชีพ')) {
        return true;
      }
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('เครื่องมือ') ||
          t.includes('อุปกรณ์') ||
          t.includes('เครื่องจักร') ||
          t.includes('วัตถุดิบ')
      );
    },
  },
  {
    id: 'capital-access',
    label: 'การเข้าถึงแหล่งทุน',
    color: '#7B5CC7',
    trackBg: 'bg-[#EFEAFA]',
    iconBg: 'bg-[#ECE5FA]',
    iconText: 'text-[#543699]',
    icon: Coins,
    matchesRecord: (rec) => {
      const texts = getRecordNeedTexts(rec);
      return texts.some(
        (t) =>
          t.includes('แหล่งทุน') ||
          t.includes('เงินทุนสนับสนุน') ||
          t.includes('เงินทุนหมุนเวียน')
      );
    },
  },
];

export function getEffectiveOccupationCategory(
  rec: SurveyRecord,
  basis: OccupationBasis
): OccupationCategory {
  if (basis === 'interested') {
    return rec.interestedOccupationCategory || 'อื่นๆ';
  }
  return rec.hasMainOccupation ? rec.mainOccupationCategory || 'อื่นๆ' : 'อื่นๆ';
}

export function computeOccupationIncomeSummary(
  activeRecords: SurveyRecord[],
  occupationBasis: OccupationBasis,
  incomeBasis: IncomeBasis,
  donutRadius = 42
) {
  const total = activeRecords.length;
  const withMainOccCount = activeRecords.filter((r) => r.hasMainOccupation).length;
  const withoutMainOccCount = total - withMainOccCount;

  const categoryBuckets = new Map<OccupationCategory, SurveyRecord[]>();
  OCCUPATION_CATEGORIES.forEach((cat) => categoryBuckets.set(cat, []));
  activeRecords.forEach((rec) => {
    const cat = getEffectiveOccupationCategory(rec, occupationBasis);
    categoryBuckets.get(cat)?.push(rec);
  });

  const donutCirc = 2 * Math.PI * donutRadius;
  let cumulativeArc = 0;

  const categoryStats = OCCUPATION_CATEGORIES.map((cat) => {
    const groupRecords = categoryBuckets.get(cat) || [];
    const count = groupRecords.length;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    const arc = total > 0 ? (count / total) * donutCirc : 0;
    const offset = cumulativeArc;
    cumulativeArc += arc;

    const avgIncome =
      count > 0
        ? Math.round(
            groupRecords.reduce(
              (sum, r) =>
                sum +
                (incomeBasis === 'household'
                  ? r.householdMonthlyIncome || 0
                  : r.learnerMonthlyIncome || 0),
              0
            ) / count
          )
        : 0;

    const groupNeeds = SKILL_NEED_DEFINITIONS.map((def) => ({
      id: def.id,
      label: def.label,
      count: groupRecords.filter((r) => def.matchesRecord(r)).length,
    }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);

    return {
      category: cat,
      count,
      pct,
      arc,
      offset,
      avgIncome,
      groupNeeds,
      records: groupRecords,
      meta: OCCUPATION_META[cat],
    };
  });

  const skillNeedStats = SKILL_NEED_DEFINITIONS.map((def) => {
    const count = activeRecords.filter((r) => def.matchesRecord(r)).length;
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    return {
      ...def,
      count,
      pct,
    };
  }).sort((a, b) => b.count - a.count);

  const maxSkillNeed = Math.max(...skillNeedStats.map((s) => s.count), 1);

  const learnerAvgIncome =
    total > 0
      ? Math.round(
          activeRecords.reduce((sum, r) => sum + (r.learnerMonthlyIncome || 0), 0) /
            total
        )
      : 0;
  const householdAvgIncome =
    total > 0
      ? Math.round(
          activeRecords.reduce(
            (sum, r) => sum + (r.householdMonthlyIncome || 0),
            0
          ) / total
        )
      : 0;

  const incomeValues = activeRecords.map((r) =>
    incomeBasis === 'household'
      ? r.householdMonthlyIncome || 0
      : r.learnerMonthlyIncome || 0
  );
  const avgMonthlyIncome =
    incomeBasis === 'household' ? householdAvgIncome : learnerAvgIncome;

  const under5k = incomeValues.filter((v) => v <= 5000).length;
  const mid5kTo10k = incomeValues.filter((v) => v > 5000 && v <= 10000).length;
  const over10k = incomeValues.filter((v) => v > 10000).length;

  const incomeBrackets = [
    {
      id: 'under-5k',
      label: 'รายได้ไม่เกิน 5,000 บาท',
      count: under5k,
      pct: total > 0 ? Math.round((under5k / total) * 100) : 0,
      barColor: '#489F74',
    },
    {
      id: 'mid-5k-10k',
      label: 'รายได้ 5,001 – 10,000 บาท',
      count: mid5kTo10k,
      pct: total > 0 ? Math.round((mid5kTo10k / total) * 100) : 0,
      barColor: '#569CD6',
    },
    {
      id: 'over-10k',
      label: 'รายได้มากกว่า 10,000 บาท',
      count: over10k,
      pct: total > 0 ? Math.round((over10k / total) * 100) : 0,
      barColor: '#E1A438',
    },
  ];

  return {
    total,
    withMainOccCount,
    withoutMainOccCount,
    donutRadius,
    donutCirc,
    categoryStats,
    skillNeedStats,
    maxSkillNeed,
    learnerAvgIncome,
    householdAvgIncome,
    avgMonthlyIncome,
    incomeBrackets,
  };
}

export type OperationalUnit =
  | 'ทม.ปาดังเบซาร์'
  | 'ทม.สะเดา'
  | 'อบต.ปริก'
  | 'อบต.สำนักแต้ว';

export type TargetGroup =
  | 'general_underprivileged'
  | 'eef_scholarship_household';

export type ReadinessLevel = 'ไม่พร้อม' | 'พร้อม' | 'ยกระดับ';

export type OccupationCategory =
  | 'เกษตรกรรม'
  | 'ประมง'
  | 'ค้าขาย'
  | 'บริการ'
  | 'อื่นๆ';

export type ChildAgeGroup = '0-5 ปี' | '6-12 ปี' | '13-18 ปี' | '18 ปีขึ้นไป';

export type ChildEducationStatus =
  | 'ยังไม่ถึงเกณฑ์เรียน'
  | 'กำลังศึกษา'
  | 'หลุดระบบการศึกษา'
  | 'จบการศึกษาแล้ว'
  | 'ไม่ได้รับการศึกษา';

export interface ChildSituation {
  id: string;
  childOrder: number;
  gender: 'ชาย' | 'หญิง' | 'ไม่ระบุ';
  age: number | '';
  ageGroup: ChildAgeGroup;
  educationStatus: ChildEducationStatus;
  educationLevelDetail: string;
  situation: string;
  needsSupport: string;
}

export interface OnePlanAspectItem {
  currentSituation: string;
  developmentNeed: string;
  partners?: string[];
}

export interface OnePlan7Aspects {
  finance: OnePlanAspectItem;
  health: OnePlanAspectItem;
  education: OnePlanAspectItem;
  housing: OnePlanAspectItem;
  welfare: OnePlanAspectItem;
  occupationIncome: OnePlanAspectItem;
  communitySocial: OnePlanAspectItem;
}

export type OnePlanAspectKey = keyof OnePlan7Aspects;

export interface CareerPlanItemSelection {
  id: string;
  category: string;
  item: string;
  detail: string;
}

export interface CareerPlanData {
  desiredOccupations: CareerPlanItemSelection[];
  existingCapitals: CareerPlanItemSelection[];
  developmentNeeds: CareerPlanItemSelection[];
  businessGoalSummary: string;
}

export interface CareerPlanCatalogItem {
  label: string;
  hint?: string;
  detailPlaceholder?: string;
}

export interface CareerPlanCatalogGroup {
  id: string;
  title: string;
  items: CareerPlanCatalogItem[];
}

export type SyncStatus = 'synced' | 'pending' | 'local_only' | 'error';

export type SpecialDataFilter =
  | 'ALL'
  | 'INCOMPLETE_ANY'
  | 'INCOMPLETE_ONEPLAN'
  | 'NO_CAREER_PLAN'
  | 'DISABILITY_OR_DEPENDENT'
  | 'OUT_OF_SCHOOL_YOUTH'
  | 'CHILDREN_OUT_OR_RISK'
  | 'LINKED_HOUSEHOLD'
  | 'FINANCIAL_DEFICIT';

export interface SurveyListPreset {
  nonce: number;
  searchText?: string;
  unitFilter?: OperationalUnit | 'ทั้งหมด';
  groupFilter?: TargetGroup | 'ทั้งหมด';
  readinessFilter?: ReadinessLevel | 'ทั้งหมด';
  vulnFilter?: string;
  occFilter?: string;
  mainOccFilter?: OccupationCategory | 'ทั้งหมด';
  genderFilter?: 'ทั้งหมด' | 'ชาย' | 'หญิง' | 'ไม่ระบุ';
  ageGroupFilter?: 'ทั้งหมด' | '15-24' | '25-59' | '60+';
  onlyAnomalies?: boolean;
  specialFilter?: SpecialDataFilter;
}

export interface CareerPlanPreset {
  nonce: number;
  mode?: 'individual' | 'analytics';
  unitFilter?: OperationalUnit | 'ทั้งหมด';
  categoryFilter?: string;
  searchText?: string;
}

export interface HouseholdReportPreset {
  nonce: number;
  unitFilter?: OperationalUnit | 'ทั้งหมด';
  typeFilter?: 'ALL' | 'LINKED_PAIR' | 'SINGLE';
  searchText?: string;
}

export interface SurveyRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  surveyedBy: string;
  syncStatus: SyncStatus;
  lastSyncedAt?: string;
  syncError?: string;
  deleted?: boolean;

  // พื้นที่และกลุ่มเป้าหมาย
  operationalUnit: OperationalUnit;
  targetGroup: TargetGroup;

  // ส่วนที่ 1: ข้อมูลทั่วไปผู้ร่วมเรียนรู้
  titlePrefix: 'นาย' | 'นาง' | 'นางสาว' | 'อื่นๆ';
  customTitlePrefix: string;
  fullName: string;
  photoDataUrl?: string;
  hasNationalId: boolean;
  nationalId: string;
  govCardType: string;
  gender: 'ชาย' | 'หญิง' | 'ไม่ระบุ';
  birthDateUnknown: boolean;
  birthDate: string;
  age: number | '';

  address: {
    houseNo: string;
    moo: string;
    soi: string;
    road: string;
    subDistrict: string;
    district: string;
    province: string;
    postalCode: string;
  };
  phone: string;

  emergencyContact: {
    name: string;
    phone: string;
    relationship:
      | 'พ่อ หรือ แม่'
      | 'ญาติ'
      | 'พี่ หรือ น้อง'
      | 'เพื่อน'
      | 'ครู หรืออาจารย์'
      | 'พี่เลี้ยง'
      | 'อื่นๆ'
      | '';
    relationshipOther: string;
  };

  educationLevel: string;
  maritalStatus:
    | 'โสด'
    | 'สมรส/อยู่ด้วยกัน'
    | 'สมรส/แยกกันอยู่'
    | 'หม้าย (คู่สมรสเสียชีวิต)'
    | 'หย่าร้าง/แยกกันอยู่'
    | '';

  hasChildren: boolean;
  children: ChildSituation[];
  householdMemberCount: number;

  // 1.11 อาชีพปัจจุบัน (หลัก / เสริม)
  hasMainOccupation: boolean;
  mainOccupation: string;
  mainOccupationCategory: OccupationCategory;
  hasSecondaryOccupation: boolean;
  secondaryOccupation: string;

  // 1.12 การเงินของผู้ร่วมเรียนรู้ (คนเดียว)
  learnerMonthlyIncome: number;
  learnerIncomeSourceDetail: string;
  learnerMonthlyExpense: number;
  learnerExpenseDetail: string;
  learnerDebt: number;
  learnerDebtDetail: string;
  learnerHasSavings: boolean;
  learnerSavingsAmount: number;

  // 1.13 การเงินรวมของครัวเรือน (ทุกคนในบ้าน)
  householdMonthlyIncome: number;
  householdIncomeSourceDetail: string;
  householdMonthlyExpense: number;
  householdExpenseDetail: string;
  householdDebt: number;
  householdDebtDetail: string;

  // 1.14 ความช่วยเหลือที่ครอบครัวเคยได้รับในปี 2569
  receivedAid2569: boolean;
  aidTypes: string[];
  aidOther: string;

  // 1.16 ในครัวเรือนของท่านมีภาระพึ่งพิงหรือไม่
  hasDependents: boolean;
  dependentTypes: string[];

  // 1.21 ลักษณะที่อยู่อาศัย
  housingType: string;
  housingTypeOther: string;

  // ลักษณะ/ประเภทผู้ร่วมเรียนรู้ทั่วไป (ผู้ตอบแบบสำรวจ)
  learnerCharacteristic: string;
  learnerDisabilityType: string;
  learnerDisabilityOther: string;
  learnerCharacteristicDetail: string;

  // ส่วนที่ 2: ความเปราะบาง (สูงสุด 3 ข้อ) และระดับความพร้อม
  vulnerabilities: string[];
  readinessLevel: ReadinessLevel;
  vulnerabilityNarrative: string;

  // ส่วนที่ 3: สถานการณ์ครัวเรือน 7 ด้าน (One Plan)
  onePlan: OnePlan7Aspects;

  // ส่วนที่ 4: อาชีพที่สนใจ / ความต้องการเพิ่มเติม / พี่เลี้ยง / ภาคี
  interestedOccupationCategory: OccupationCategory;
  interestedOccupationDetail: string;
  careerDevelopmentNeeds: string[];
  mentorName: string;
  partnerAgency: string;

  // ส่วนที่ 5: แผนอาชีพ / แผนพัฒนาธุรกิจ (รายบุคคล / รายครัวเรือน)
  careerPlan?: CareerPlanData;

  // การเชื่อมโยงครัวเรือน (1 ครัวเรือน มีผู้ร่วมเรียนรู้ไม่เกิน 2 คน)
  hasHouseholdLink?: boolean;
  linkedLearnerId?: string;
  householdLinkRelation?: string;
}

export const OPERATIONAL_UNITS: OperationalUnit[] = [
  'ทม.ปาดังเบซาร์',
  'ทม.สะเดา',
  'อบต.ปริก',
  'อบต.สำนักแต้ว',
];

export const TARGET_GROUP_LABELS: Record<TargetGroup, string> = {
  general_underprivileged: 'กลุ่มผู้เรียนรู้ที่เป็นผู้ด้อยโอกาส/ขาดแคลนทุนทรัพย์',
  eef_scholarship_household: 'ผู้ร่วมเรียนรู้ประเภทครัวเรือนของนักเรียนทุนเสมอภาค กสศ.',
};

export const TARGET_GROUP_SHORT_LABELS: Record<TargetGroup, string> = {
  general_underprivileged: 'ผู้ด้อยโอกาส/ขาดแคลนทุนทรัพย์',
  eef_scholarship_household: 'ครัวเรือนนักเรียนทุนเสมอภาค กสศ.',
};

export const EDUCATION_LEVELS: string[] = [
  'ไม่ได้รับการศึกษา',
  'ต่ำกว่าประถมศึกษา',
  'ประถมศึกษา',
  'มัธยมศึกษาตอนต้น',
  'มัธยมศึกษาตอนปลาย',
  'ประกาศนียบัตรวิชาชีพ (ปวช.)',
  'ประกาศนียบัตรวิชาชีพชั้นสูง (ปวส.)/อนุปริญญา',
  'ปริญญาตรี',
  'สูงกว่าปริญญาตรี',
];

export const AID_TYPES_2569: string[] = [
  'เงินสงเคราะห์',
  'เงินทุนประกอบอาชีพ',
  'เงินซ่อมแซมบ้าน',
  'เบี้ยยังชีพผู้สูงอายุ',
  'เบี้ยความพิการ',
  'เครื่องช่วยความพิการ',
];

export const DEPENDENT_BURDEN_OPTIONS: string[] = [
  'มีผู้สูงอายุมากกว่า 60 ปี',
  'มีผู้พิการ',
  'มีโรคเรื้อรัง (ยกเว้นความดัน เบาหวาน)',
  'เป็นพ่อ/แม่เลี้ยงเดี่ยว',
  'มีคนอายุ 15-65 ปี ที่ว่างงาน (ที่ไม่ใช่นักเรียน/นักศึกษา)',
];

export const HOUSING_TYPE_OPTIONS: string[] = [
  'บ้านของตนเอง/เจ้าของบ้าน',
  'อยู่บ้านเช่า/เช่าอยู่อาศัย',
  'อยู่กับผู้อื่น (อยู่ฟรี)',
  'บ้านพักอาศัยชั่วคราว (เช่น แคมป์คนงาน/ที่พักคนงานก่อสร้าง)',
  'บ้านจากโครงการ หน่วยงาน สนับสนุน',
  'ที่พักของนายจ้าง',
  'อยู่กับผู้อื่น (เสียค่าใช้จ่าย)',
  'อื่น ๆ',
];

export const LEARNER_CHARACTERISTIC_OPTIONS: string[] = [
  'แรงงานนอกระบบ',
  'ผู้สูงอายุ',
  'ผู้ว่างงาน',
  'ผู้พิการ',
  'คนไร้บ้าน',
  'คนจนเมือง',
  'ผู้พ้นโทษ',
  'ผู้ต้องขัง',
  'เด็กและเยาวชนในกระบวนการยุติธรรม',
  'ผู้ติดเชื้อ HIV/โรคเอดส์ หรือครอบครัวผู้ที่ได้รับผลกระทบ',
  'ผู้ติดยาเสพติด',
  'ผู้ด้อยโอกาสอื่น ๆ',
  'เยาวชนนอกระบบการศึกษา (อายุ 15 - 24 ปี)',
];

export const DISABILITY_TYPE_OPTIONS: string[] = [
  'ทางการมองเห็น',
  'ทางการได้ยิน',
  'ทางสติปัญญา',
  'ทางร่างกายหรือการเคลื่อนไหว',
  'อื่น ๆ',
];

export const THAI_MONTHS: Array<{ value: number; label: string }> = [
  { value: 1, label: 'มกราคม' },
  { value: 2, label: 'กุมภาพันธ์' },
  { value: 3, label: 'มีนาคม' },
  { value: 4, label: 'เมษายน' },
  { value: 5, label: 'พฤษภาคม' },
  { value: 6, label: 'มิถุนายน' },
  { value: 7, label: 'กรกฎาคม' },
  { value: 8, label: 'สิงหาคม' },
  { value: 9, label: 'กันยายน' },
  { value: 10, label: 'ตุลาคม' },
  { value: 11, label: 'พฤศจิกายน' },
  { value: 12, label: 'ธันวาคม' },
];

export const VULNERABILITY_OPTIONS: string[] = [
  'รายได้น้อย/ยากจน',
  'ไม่มีอาชีพ/อาชีพไม่มั่นคง',
  'ผู้สูงอายุที่ต้องการการดูแล',
  'ผู้พิการ/มีข้อจำกัดในการดำรงชีวิต',
  'พ่อ/แม่ เลี้ยงเดี่ยว',
  'ผู้ไม่มีผู้ดูแล/ขาดผู้ดูแล',
  'พ่อ/แม่ เลี้ยงเดี่ยว(เสมือน)',
  'ติดสารเสพติด',
  'เด็ก/เยาวชนที่หลุดระบบการศึกษา',
  'เคยต้องโทษทางกฎหมาย',
  'ผู้มีภาระดูแลสมาชิกในครอบครัว',
  'ผู้ประสบปัญหาด้านสุขภาพ',
  'ผู้ประสบปัญหาด้านที่อยู่อาศัย',
  'ผู้ได้รับผลกระทบจากภัยพิบัติ',
  'กลุ่มชาติพันธุ์/กลุ่มประชากรเฉพาะ',
  'ผู้ไม่มีสถานะทางทะเบียน/กฎหมาย',
];

export const OCCUPATION_CATEGORIES: OccupationCategory[] = [
  'เกษตรกรรม',
  'ประมง',
  'ค้าขาย',
  'บริการ',
  'อื่นๆ',
];

export const CAREER_NEED_OPTIONS: string[] = [
  'ความรู้และทักษะเพิ่มเติม',
  'เครื่องมือและอุปกรณ์ประกอบอาชีพ',
  'การตลาด การเพิ่มมูลค่า และการสร้างรายได้',
];

export const READINESS_LEVELS: ReadinessLevel[] = ['ไม่พร้อม', 'พร้อม', 'ยกระดับ'];

export const THAI_WELFARE_AGENCIES: string[] = [
  'สำนักงานพัฒนาสังคมและความมั่นคงของมนุษย์จังหวัด (พมจ.)',
  'กองสวัสดิการสังคม องค์กรปกครองส่วนท้องถิ่น (อปท./เทศบาล/อบต.)',
  'สำนักงานส่งเสริมการเรียนรู้ (สกร.)',
  'กองทุนเพื่อความเสมอภาคทางการศึกษา (กสศ.)',
  'สำนักงานจัดหางานจังหวัด / พัฒนาฝีมือแรงงาน',
  'โรงพยาบาลส่งเสริมสุขภาพตำบล (รพ.สต.) / สาธารณสุข',
  'ศูนย์คุ้มครองคนไร้ที่พึ่ง / บ้านพักเด็กและครอบครัว',
  'อาสาสมัครพัฒนาสังคมและความมั่นคงของมนุษย์ (อพม.) / อสม.',
  'สำนักงานยุติธรรมจังหวัด / ศูนย์ดำรงธรรม',
  'สถาบันพัฒนาองค์กรชุมชน (พอช.) / กองทุนหมู่บ้าน',
  'สำนักงานเกษตรอำเภอ / สำนักงานพัฒนาชุมชนอำเภอ (พช.)',
  'มูลนิธิ / องค์กรสาธารณประโยชน์ / ภาคประชาสังคม',
];

export const ONE_PLAN_ASPECT_META: Array<{
  key: keyof OnePlan7Aspects;
  number: number;
  label: string;
}> = [
  { key: 'finance', number: 1, label: 'การเงิน' },
  { key: 'health', number: 2, label: 'สุขภาพ' },
  { key: 'education', number: 3, label: 'การศึกษา' },
  { key: 'housing', number: 4, label: 'ที่อยู่อาศัย' },
  { key: 'welfare', number: 5, label: 'สิทธิสวัสดิการ' },
  { key: 'occupationIncome', number: 6, label: 'อาชีพ/รายได้' },
  { key: 'communitySocial', number: 7, label: 'สังคม/ชุมชน' },
];

export const CAREER_OCCUPATION_GROUPS: CareerPlanCatalogGroup[] = [
  {
    id: 'occ-agri',
    title: '1. กลุ่มอาชีพเกษตรกรรมและการเพาะปลูก',
    items: [
      { label: 'ปลูกผักสวนครัว / ผักปลอดสาร', detailPlaceholder: 'ระบุชนิดผัก พื้นที่ปลูก หรือเป้าหมาย...' },
      { label: 'ปลูกพืชสมุนไพร', detailPlaceholder: 'ระบุชนิดสมุนไพร หรือรูปแบบการปลูก...' },
      { label: 'เพาะเห็ด', detailPlaceholder: 'ระบุชนิดเห็ด โรงเรือน หรือขนาดการเพาะ...' },
      { label: 'ปลูกไม้ดอก / ไม้ประดับ', detailPlaceholder: 'ระบุชนิดไม้ดอก/ไม้ประดับ...' },
      { label: 'เพาะต้นกล้า / ขยายพันธุ์พืช', detailPlaceholder: 'ระบุพันธุ์พืชหรือชนิดต้นกล้า...' },
      { label: 'ทำเกษตรผสมผสาน', detailPlaceholder: 'ระบุพืช/กิจกรรมเกษตรผสมผสาน...' },
      { label: 'เลี้ยงสัตว์เพื่อจำหน่าย', detailPlaceholder: 'ระบุชนิดสัตว์ จำนวน หรือรูปแบบการเลี้ยง...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุอาชีพเกษตรกรรมเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-fishery',
    title: '2. กลุ่มอาชีพประมงและเพาะเลี้ยงสัตว์น้ำ',
    items: [
      { label: 'จับสัตว์น้ำตามธรรมชาติเพื่อจำหน่าย', detailPlaceholder: 'ระบุประเภทสัตว์น้ำ หรือแหล่งจับ...' },
      { label: 'เพาะเลี้ยงสัตว์น้ำจืด/น้ำเค็ม/ชายฝั่ง', detailPlaceholder: 'ระบุชนิดสัตว์น้ำ บ่อเลี้ยง หรือกระชัง...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุอาชีพประมงเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-food',
    title: '3. กลุ่มอาชีพอาหารและเครื่องดื่ม',
    items: [
      { label: 'ทำอาหารจำหน่าย', detailPlaceholder: 'ระบุเมนูอาหารหรือรูปแบบการจำหน่าย...' },
      { label: 'ทำขนมไทย / ขนมพื้นบ้าน', detailPlaceholder: 'ระบุชนิดขนมไทยหรือขนมพื้นบ้าน...' },
      { label: 'ทำเบเกอรี่', detailPlaceholder: 'ระบุชนิดขนมเบเกอรี่...' },
      { label: 'ผลิตเครื่องดื่ม / น้ำสมุนไพร', detailPlaceholder: 'ระบุชนิดเครื่องดื่มหรือน้ำสมุนไพร...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุอาชีพอาหารและเครื่องดื่มเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-processing',
    title: '4. กลุ่มอาชีพแปรรูปผลิตภัณฑ์และผลิตภัณฑ์ชุมชน',
    items: [
      { label: 'แปรรูปผลผลิตทางการเกษตร', detailPlaceholder: 'ระบุผลผลิตที่นำมาแปรรูป...' },
      {
        label: 'แปรรูปสัตว์น้ำ',
        hint: 'เช่น ปลาแดดเดียว ปลาส้ม กะปิ ปลาเส้น ลูกชิ้นปลา',
        detailPlaceholder: 'ระบุผลิตภัณฑ์แปรรูปสัตว์น้ำ เช่น ปลาแดดเดียว ปลาส้ม กะปิ...',
      },
      { label: 'ผลิตเครื่องแกง / น้ำพริก / เครื่องปรุงสำเร็จรูป', detailPlaceholder: 'ระบุชนิดเครื่องแกง น้ำพริก หรือเครื่องปรุง...' },
      { label: 'ผลิตอาหารแห้ง / อาหารแปรรูป / อาหารพร้อมรับประทาน', detailPlaceholder: 'ระบุชนิดอาหารแห้งหรืออาหารแปรรูป...' },
      { label: 'ผลิตผลิตภัณฑ์จากสมุนไพร', detailPlaceholder: 'ระบุผลิตภัณฑ์สมุนไพร...' },
      { label: 'ผลิตสบู่ / แชมพู / ผลิตภัณฑ์ดูแลร่างกาย', detailPlaceholder: 'ระบุชนิดผลิตภัณฑ์ดูแลร่างกาย...' },
      { label: 'แปรรูปยางพารา', detailPlaceholder: 'ระบุผลิตภัณฑ์แปรรูปยางพารา...' },
      { label: 'ผลิตผลิตภัณฑ์จากวัสดุธรรมชาติหรือวัสดุเหลือใช้', detailPlaceholder: 'ระบุวัสดุและผลิตภัณฑ์ที่ผลิต...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุงานแปรรูปผลิตภัณฑ์เพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-craft',
    title: '5. กลุ่มอาชีพงานฝีมือและหัตถกรรม',
    items: [
      { label: 'จักสาน / งานไม้ไผ่', detailPlaceholder: 'ระบุชิ้นงานจักสานหรืองานไม้ไผ่...' },
      { label: 'ตัดเย็บเสื้อผ้า', detailPlaceholder: 'ระบุประเภทเสื้อผ้าหรืองานตัดเย็บ...' },
      { label: 'เย็บกระเป๋า / ผลิตภัณฑ์จากผ้า', detailPlaceholder: 'ระบุรูปแบบกระเป๋าหรือผลิตภัณฑ์ผ้า...' },
      { label: 'ทำเครื่องประดับ / ของตกแต่ง / ทำของที่ระลึก', detailPlaceholder: 'ระบุชนิดเครื่องประดับหรือของที่ระลึก...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุงานฝีมือและหัตถกรรมเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-trade',
    title: '6. กลุ่มอาชีพค้าขายและธุรกิจส่วนตัว',
    items: [
      { label: 'เปิดร้านขายสินค้า', detailPlaceholder: 'ระบุประเภทสินค้าและรูปแบบร้าน...' },
      { label: 'ขายอาหาร / เครื่องดื่ม', detailPlaceholder: 'ระบุประเภทอาหาร/เครื่องดื่มที่จำหน่าย...' },
      { label: 'จำหน่ายผลิตภัณฑ์ชุมชน', detailPlaceholder: 'ระบุผลิตภัณฑ์ชุมชนที่จำหน่าย...' },
      { label: 'จำหน่ายผลผลิตทางการเกษตร', detailPlaceholder: 'ระบุผลผลิตทางการเกษตรที่จำหน่าย...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุอาชีพค้าขายเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-service',
    title: '7. กลุ่มอาชีพบริการและทักษะเฉพาะทาง',
    items: [
      { label: 'เสริมสวย / ตัดผม', detailPlaceholder: 'ระบุบริการเสริมสวยหรือตัดผม...' },
      { label: 'นวดแผนไทย', detailPlaceholder: 'ระบุทักษะการนวดแผนไทย/ประสบการณ์...' },
      { label: 'ซักรีด', detailPlaceholder: 'ระบุรูปแบบบริการซักรีด...' },
      { label: 'ดูแลเด็ก / ผู้สูงอายุ', detailPlaceholder: 'ระบุรายละเอียดการดูแลเด็กหรือผู้สูงอายุ...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุงานบริการเพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-digital',
    title: '8. กลุ่มอาชีพดิจิทัลและอาชีพออนไลน์',
    items: [
      { label: 'ขายสินค้าออนไลน์ / นายหน้าสินค้าออนไลน์', detailPlaceholder: 'ระบุสินค้าและแพลตฟอร์มออนไลน์...' },
      { label: 'ผลิตสื่อ / สร้างคอนเทนต์ออนไลน์', detailPlaceholder: 'ระบุรูปแบบสื่อหรือคอนเทนต์...' },
      { label: 'ออกแบบกราฟิก / สื่อประชาสัมพันธ์', detailPlaceholder: 'ระบุงานออกแบบกราฟิกหรือเครื่องมือที่ใช้...' },
      { label: 'ถ่ายภาพ / ตัดต่อวิดีโอ', detailPlaceholder: 'ระบุรายละเอียดการถ่ายภาพหรือตัดต่อ...' },
      { label: 'รับทำงานเอกสาร / พิมพ์งาน', detailPlaceholder: 'ระบุประเภทงานเอกสาร...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุอาชีพออนไลน์เพิ่มเติม...' },
    ],
  },
  {
    id: 'occ-repair',
    title: '9. กลุ่มอาชีพช่างและงานซ่อมบำรุง',
    items: [
      { label: 'ซ่อมรถจักรยานยนต์ / ซ่อมรถยนต์', detailPlaceholder: 'ระบุทักษะงานซ่อมรถ...' },
      { label: 'ซ่อมเครื่องใช้ไฟฟ้า / ซ่อมอุปกรณ์อิเล็กทรอนิกส์', detailPlaceholder: 'ระบุประเภทเครื่องใช้ไฟฟ้า...' },
      { label: 'ช่างไม้ / ผลิตเฟอร์นิเจอร์', detailPlaceholder: 'ระบุงานไม้หรือเฟอร์นิเจอร์...' },
      { label: 'ช่างเชื่อม / งานโลหะ', detailPlaceholder: 'ระบุงานเชื่อมหรืองานโลหะ...' },
      { label: 'ช่างก่อสร้าง / งานปูน', detailPlaceholder: 'ระบุลักษณะงานก่อสร้าง/งานปูน...' },
      { label: 'ช่างอลูมิเนียม / งานกระจก', detailPlaceholder: 'ระบุลักษณะงานอลูมิเนียม/กระจก...' },
      { label: 'ช่างแอร์ / ซ่อมเครื่องปรับอากาศ', detailPlaceholder: 'ระบุงานติดตั้ง/ล้าง/ซ่อมแอร์...' },
      { label: 'ช่างซ่อมอุปกรณ์และเครื่องมือการเกษตร', detailPlaceholder: 'ระบุชนิดอุปกรณ์การเกษตร...' },
      { label: 'อื่น ๆ', detailPlaceholder: 'ระบุงานช่างและซ่อมบำรุงเพิ่มเติม...' },
    ],
  },
];

export const CAREER_CAPITAL_GROUPS: CareerPlanCatalogGroup[] = [
  {
    id: 'cap-human',
    title: '1. ทุนด้านบุคคลและทักษะ',
    items: [
      { label: 'ความรู้และความสามารถเฉพาะด้าน', detailPlaceholder: 'ระบุความรู้/ความสามารถเฉพาะด้านที่มี...' },
      { label: 'ทักษะฝีมือ / งานช่าง / งานประดิษฐ์', detailPlaceholder: 'ระบุทักษะฝีมือหรืองานช่างที่มี...' },
      { label: 'ประสบการณ์ในการประกอบอาชีพ', detailPlaceholder: 'ระบุอาชีพเดิมและระยะเวลาประสบการณ์...' },
      { label: 'ทักษะการผลิตอาหาร / ทำขนม / แปรรูปผลิตภัณฑ์', detailPlaceholder: 'ระบุเมนู/ผลิตภัณฑ์ที่ทำได้แล้ว...' },
      { label: 'ทักษะการเกษตร / เลี้ยงสัตว์ / ประมง', detailPlaceholder: 'ระบุทักษะการเพาะปลูก/เลี้ยงสัตว์ที่มี...' },
      { label: 'ทักษะการค้าขาย / การตลาด', detailPlaceholder: 'ระบุประสบการณ์การขาย...' },
      { label: 'ทักษะด้านเทคโนโลยี / ดิจิทัล', detailPlaceholder: 'ระบุทักษะดิจิทัลหรือแอปที่ใช้งานเป็น...' },
    ],
  },
  {
    id: 'cap-resource',
    title: '2. ทุนด้านทรัพยากรและพื้นที่',
    items: [
      { label: 'ที่ดิน / พื้นที่ทำการเกษตร', detailPlaceholder: 'ระบุขนาดพื้นที่หรือกรรมสิทธิ์ที่ดิน...' },
      { label: 'พื้นที่สำหรับประกอบอาชีพ / ผลิตสินค้า', detailPlaceholder: 'ระบุลักษณะพื้นที่หรือสถานที่ที่มี...' },
      { label: 'แหล่งน้ำ / บ่อน้ำ / พื้นที่เพาะเลี้ยงสัตว์น้ำ', detailPlaceholder: 'ระบุจำนวนบ่อหรือแหล่งน้ำ...' },
      { label: 'วัตถุดิบจากธรรมชาติในชุมชน', detailPlaceholder: 'ระบุชนิดวัตถุดิบในชุมชน...' },
      { label: 'วัตถุดิบจากผลผลิตทางการเกษตร / ประมง', detailPlaceholder: 'ระบุผลผลิตที่มีอยู่...' },
      { label: 'พืช / สัตว์ / ผลผลิตที่มีอยู่ในครัวเรือน', detailPlaceholder: 'ระบุพืช/สัตว์ที่มีอยู่เดิม...' },
    ],
  },
  {
    id: 'cap-tools',
    title: '3. ทุนด้านเครื่องมือและอุปกรณ์',
    items: [
      { label: 'เครื่องมือประกอบอาชีพ', detailPlaceholder: 'ระบุเครื่องมือที่มีอยู่...' },
      { label: 'เครื่องจักร / อุปกรณ์การผลิต', detailPlaceholder: 'ระบุเครื่องจักรหรืออุปกรณ์...' },
      { label: 'อุปกรณ์แปรรูปอาหาร / ผลิตภัณฑ์', detailPlaceholder: 'ระบุอุปกรณ์แปรรูปที่มี...' },
      { label: 'อุปกรณ์งานช่าง / งานฝีมือ', detailPlaceholder: 'ระบุอุปกรณ์งานช่าง/งานฝีมือที่มี...' },
      { label: 'อุปกรณ์เทคโนโลยี / คอมพิวเตอร์ / โทรศัพท์', detailPlaceholder: 'ระบุอุปกรณ์ไอทีที่มี...' },
      { label: 'ยานพาหนะสำหรับประกอบอาชีพ', detailPlaceholder: 'ระบุประเภทยานพาหนะ (รถเข็น/มอเตอร์ไซค์/รถยนต์)...' },
    ],
  },
  {
    id: 'cap-finance',
    title: '4. ทุนด้านการเงิน',
    items: [
      { label: 'เงินทุนส่วนตัว / เงินออม', detailPlaceholder: 'ระบุวงเงินโดยประมาณ (ถ้ามี)...' },
      { label: 'เงินทุนหมุนเวียนจากการประกอบอาชีพ', detailPlaceholder: 'ระบุรายละเอียดเงินทุนหมุนเวียน...' },
      { label: 'แหล่งเงินทุน / แหล่งสินเชื่อที่เข้าถึงได้', detailPlaceholder: 'ระบุแหล่งทุนที่เข้าถึงได้ เช่น กองทุนหมู่บ้าน...' },
    ],
  },
  {
    id: 'cap-network',
    title: '5. ทุนด้านเครือข่ายและความสัมพันธ์',
    items: [
      { label: 'สมาชิกกลุ่มอาชีพ / กลุ่มวิสาหกิจชุมชน', detailPlaceholder: 'ระบุชื่อกลุ่มอาชีพ/วิสาหกิจชุมชน...' },
      { label: 'เครือข่ายเกษตรกร / ผู้ประกอบการ / ผู้ผลิต', detailPlaceholder: 'ระบุเครือข่ายผู้ผลิต...' },
      { label: 'เครือข่ายลูกค้า / ผู้ซื้อ / ผู้รับซื้อผลผลิต', detailPlaceholder: 'ระบุผู้รับซื้อหรือเครือข่ายลูกค้า...' },
      { label: 'เครือข่ายหน่วยงาน / องค์กรที่ให้การสนับสนุน', detailPlaceholder: 'ระบุหน่วยงานที่สนับสนุน...' },
      { label: 'ครอบครัวหรือสมาชิกในครัวเรือนที่ช่วยประกอบอาชีพ', detailPlaceholder: 'ระบุจำนวนสมาชิกที่ช่วยทำ...' },
    ],
  },
  {
    id: 'cap-market',
    title: '6. ทุนด้านการตลาดและช่องทางจำหน่าย',
    items: [
      { label: 'มีลูกค้าประจำอยู่แล้ว', detailPlaceholder: 'ระบุกลุ่มลูกค้าประจำ...' },
      { label: 'มีช่องทางจำหน่ายสินค้าอยู่แล้ว', detailPlaceholder: 'ระบุตลาดนัด/แหล่งจำหน่าย...' },
      { label: 'มีหน้าร้าน / แผงขายสินค้า', detailPlaceholder: 'ระบุทำเลหน้าร้าน/แผงขาย...' },
      { label: 'มีช่องทางจำหน่ายผ่านออนไลน์', detailPlaceholder: 'ระบุเพจ/Line/TikTok/แพลตฟอร์ม...' },
      { label: 'มีผลิตภัณฑ์ / สินค้าที่สามารถจำหน่ายได้อยู่แล้ว', detailPlaceholder: 'ระบุสินค้าที่มีจำหน่ายแล้ว...' },
    ],
  },
];

export const CAREER_DEVELOPMENT_NEED_GROUPS: CareerPlanCatalogGroup[] = [
  {
    id: 'need-skill',
    title: '1. ด้านการพัฒนาความรู้และทักษะอาชีพ',
    items: [
      { label: 'เรียนรู้ทักษะอาชีพใหม่', detailPlaceholder: 'ระบุทักษะอาชีพใหม่ที่ต้องการเรียนรู้...' },
      { label: 'พัฒนาทักษะจากอาชีพเดิมที่ทำอยู่', detailPlaceholder: 'ระบุทักษะเดิมที่ต้องการต่อยอด...' },
    ],
  },
  {
    id: 'need-product',
    title: '2. ด้านการพัฒนาผลิตภัณฑ์และการผลิต',
    items: [
      { label: 'การพัฒนาสินค้า / ผลิตภัณฑ์ใหม่', detailPlaceholder: 'ระบุสินค้าที่ต้องการพัฒนา...' },
      { label: 'การปรับปรุงคุณภาพสินค้า / ผลิตภัณฑ์เดิม', detailPlaceholder: 'ระบุจุดที่ต้องการปรับปรุงคุณภาพ...' },
      { label: 'การเพิ่มมูลค่าผลผลิต / การแปรรูปผลิตภัณฑ์', detailPlaceholder: 'ระบุแนวทางเพิ่มมูลค่า/แปรรูป...' },
      { label: 'การออกแบบสินค้า / บรรจุภัณฑ์', detailPlaceholder: 'ระบุความต้องการด้านบรรจุภัณฑ์/โลโก้...' },
      { label: 'การพัฒนาสูตร / เทคนิคการผลิต', detailPlaceholder: 'ระบุสูตรหรือเทคนิคที่ต้องการพัฒนา...' },
      { label: 'ความรู้ด้านมาตรฐานสินค้า / ความสะอาด / ความปลอดภัย', detailPlaceholder: 'ระบุมาตรฐานที่สนใจ เช่น อย./ฮาลาล/มผช....' },
      { label: 'การเพิ่มประสิทธิภาพและลดต้นทุนการผลิต', detailPlaceholder: 'ระบุประเด็นต้นทุนที่ต้องการลด...' },
    ],
  },
  {
    id: 'need-business',
    title: '3. ด้านการบริหารจัดการอาชีพและธุรกิจ',
    items: [
      { label: 'การวางแผนเริ่มต้นประกอบอาชีพ', detailPlaceholder: 'ระบุแผนเริ่มต้นที่ต้องการ...' },
      { label: 'การวางแผนการผลิตและจัดการวัตถุดิบ', detailPlaceholder: 'ระบุเรื่องการจัดการวัตถุดิบ/สต็อก...' },
      { label: 'การคำนวณต้นทุนและกำไร', detailPlaceholder: 'ระบุรายละเอียดเพิ่มเติม...' },
      { label: 'การกำหนดราคาสินค้า / ค่าบริการ', detailPlaceholder: 'ระบุรายละเอียดเพิ่มเติม...' },
      { label: 'การบริหารจัดการเงินทุนและเงินหมุนเวียน', detailPlaceholder: 'ระบุรายละเอียดเพิ่มเติม...' },
      { label: 'การจัดทำบัญชีรายรับ-รายจ่ายจากการประกอบอาชีพ', detailPlaceholder: 'ระบุรูปแบบการจดบัญชีที่ต้องการ...' },
      { label: 'การบริหารจัดการธุรกิจ / กิจการขนาดเล็ก', detailPlaceholder: 'ระบุประเด็นบริหารจัดการกิจการ...' },
    ],
  },
  {
    id: 'need-market',
    title: '4. ด้านการตลาดและการสร้างรายได้',
    items: [
      { label: 'การวางแผนการตลาดและการจำหน่ายสินค้า', detailPlaceholder: 'ระบุรายละเอียดเพิ่มเติม...' },
      { label: 'การหาตลาด / แหล่งจำหน่ายสินค้าใหม่', detailPlaceholder: 'ระบุตลาดหรือพื้นที่ที่ต้องการขยาย...' },
      { label: 'การขายสินค้าออนไลน์', detailPlaceholder: 'ระบุแพลตฟอร์มออนไลน์ที่สนใจ...' },
      { label: 'การใช้สื่อสังคมออนไลน์เพื่อประชาสัมพันธ์สินค้า', detailPlaceholder: 'ระบุสื่อสังคมออนไลน์ที่สนใจ...' },
      { label: 'การไลฟ์สด / การสร้างคอนเทนต์เพื่อขายสินค้า', detailPlaceholder: 'ระบุรายละเอียดเพิ่มเติม...' },
      { label: 'การสร้างแบรนด์ / การสร้างความน่าเชื่อถือให้สินค้า', detailPlaceholder: 'ระบุชื่อแบรนด์หรือภาพลักษณ์ที่ต้องการ...' },
      { label: 'การสร้างเครือข่ายลูกค้าและช่องทางจำหน่าย', detailPlaceholder: 'ระบุช่องทางเป้าหมาย...' },
    ],
  },
  {
    id: 'need-tools',
    title: '5. ด้านเครื่องมือ อุปกรณ์ และปัจจัยสนับสนุน',
    items: [
      { label: 'ต้องการเครื่องมือ / อุปกรณ์สำหรับประกอบอาชีพ', detailPlaceholder: 'ระบุรายการเครื่องมือ/อุปกรณ์ที่ต้องการ...' },
      { label: 'ต้องการเครื่องจักร / อุปกรณ์สำหรับการผลิต', detailPlaceholder: 'ระบุเครื่องจักรที่ต้องการ...' },
      { label: 'ต้องการอุปกรณ์สำหรับแปรรูปผลิตภัณฑ์', detailPlaceholder: 'ระบุอุปกรณ์แปรรูปที่ต้องการ...' },
      { label: 'ต้องการอุปกรณ์ด้านเทคโนโลยี / ดิจิทัล', detailPlaceholder: 'ระบุอุปกรณ์ดิจิทัลที่ต้องการ...' },
      { label: 'ต้องการวัตถุดิบ / วัสดุสำหรับเริ่มต้นประกอบอาชีพ', detailPlaceholder: 'ระบุวัตถุดิบตั้งต้นที่ต้องการ...' },
      { label: 'ต้องการพื้นที่ / สถานที่สำหรับประกอบอาชีพ', detailPlaceholder: 'ระบุลักษณะพื้นที่/ทำเลที่ต้องการ...' },
    ],
  },
  {
    id: 'need-support',
    title: '6. ด้านการเข้าถึงโอกาสและการสนับสนุน',
    items: [
      { label: 'ต้องการเข้าร่วมอบรม / ฝึกปฏิบัติอาชีพ', detailPlaceholder: 'ระบุหัวข้ออบรมที่ต้องการ...' },
      { label: 'ต้องการศึกษาดูงาน / เรียนรู้จากผู้มีประสบการณ์', detailPlaceholder: 'ระบุแหล่งเรียนรู้หรืออาชีพที่อยากดูงาน...' },
      { label: 'ต้องการคำปรึกษาจากผู้เชี่ยวชาญ / ผู้ประกอบอาชีพ', detailPlaceholder: 'ระบุเรื่องที่ต้องการคำปรึกษา...' },
      { label: 'ต้องการรวมกลุ่มเพื่อประกอบอาชีพ', detailPlaceholder: 'ระบุลักษณะการรวมกลุ่ม...' },
      { label: 'ต้องการเชื่อมโยงเครือข่ายผู้ผลิต / ผู้จำหน่าย / ผู้รับซื้อ', detailPlaceholder: 'ระบุเครือข่ายที่ต้องการเชื่อมโยง...' },
      { label: 'ต้องการเข้าถึงแหล่งทุน / เงินทุนสนับสนุน', detailPlaceholder: 'ระบุวงเงินหรือวัตถุประสงค์การใช้ทุน...' },
    ],
  },
];

export function makeCareerSelectionId(category: string, item: string): string {
  return `${category}::${item}`;
}

export function createEmptyCareerPlan(): CareerPlanData {
  return {
    desiredOccupations: [],
    existingCapitals: [],
    developmentNeeds: [],
    businessGoalSummary: '',
  };
}

export function normalizeCareerPlan(raw?: Partial<CareerPlanData> | null): CareerPlanData {
  const cleanList = (list: unknown): CareerPlanItemSelection[] => {
    if (!Array.isArray(list)) return [];
    return list
      .filter((x): x is Partial<CareerPlanItemSelection> => Boolean(x && typeof x === 'object'))
      .map((x) => {
        const category = typeof x.category === 'string' ? x.category : '';
        const item = typeof x.item === 'string' ? x.item : '';
        return {
          id: typeof x.id === 'string' && x.id ? x.id : makeCareerSelectionId(category, item),
          category,
          item,
          detail: typeof x.detail === 'string' ? x.detail : '',
        };
      })
      .filter((x) => x.category && x.item);
  };
  return {
    desiredOccupations: cleanList(raw?.desiredOccupations),
    existingCapitals: cleanList(raw?.existingCapitals),
    developmentNeeds: cleanList(raw?.developmentNeeds),
    businessGoalSummary:
      typeof raw?.businessGoalSummary === 'string' ? raw.businessGoalSummary : '',
  };
}

function stripCareerGroupPrefix(title: string): string {
  return title.replace(/^\d+\.\s*/, '').trim();
}

function joinThaiItems(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} และ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} และ${items[items.length - 1]}`;
}

function formatCareerItemText(sel: CareerPlanItemSelection): string {
  const detail = sel.detail.trim();
  const isOther = sel.item.replace(/\s+/g, '') === 'อื่นๆ';
  if (isOther && detail) {
    return `${stripCareerGroupPrefix(sel.category)} (${detail})`;
  }
  return detail ? `${sel.item} (${detail})` : sel.item;
}

export function generateCareerPlanSummary(
  plan: Pick<CareerPlanData, 'desiredOccupations' | 'existingCapitals' | 'developmentNeeds'>
): string {
  const sections: string[] = [];

  if (plan.desiredOccupations.length > 0) {
    const occText = joinThaiItems(plan.desiredOccupations.map(formatCareerItemText));
    sections.push(`แนวทางอาชีพที่ต้องการพัฒนา: ต้องการประกอบอาชีพและสร้างรายได้ด้าน ${occText}`);
  }

  if (plan.existingCapitals.length > 0) {
    const capText = joinThaiItems(plan.existingCapitals.map(formatCareerItemText));
    sections.push(`ทุนและทรัพยากรที่มีอยู่เดิม: มีต้นทุนเดิมที่พร้อมต่อยอด ได้แก่ ${capText}`);
  }

  if (plan.developmentNeeds.length > 0) {
    const grouped = new Map<string, string[]>();
    plan.developmentNeeds.forEach((sel) => {
      const cat = stripCareerGroupPrefix(sel.category) || 'ด้านอื่นๆ';
      const arr = grouped.get(cat) || [];
      arr.push(formatCareerItemText(sel));
      grouped.set(cat, arr);
    });

    if (grouped.size === 1) {
      const [[cat, items]] = Array.from(grouped.entries());
      sections.push(
        `แผนการพัฒนาและสิ่งที่ต้องการเรียนรู้/สนับสนุน (${cat}): ได้แก่ ${joinThaiItems(items)}`
      );
    } else {
      const lines = Array.from(grouped.entries()).map(
        ([cat, items]) => `- ${cat}: ${joinThaiItems(items)}`
      );
      sections.push(
        `แผนการพัฒนาและสิ่งที่ต้องการเรียนรู้/สนับสนุนเพิ่มเติม:\n${lines.join('\n')}`
      );
    }
  }

  return sections.join('\n\n');
}

export function createEmptySurvey(): SurveyRecord {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    surveyedBy: '',
    syncStatus: 'local_only',
    operationalUnit: 'ทม.สะเดา',
    targetGroup: 'general_underprivileged',
    titlePrefix: 'นาง',
    customTitlePrefix: '',
    fullName: '',
    photoDataUrl: '',
    hasNationalId: true,
    nationalId: '',
    govCardType: '',
    gender: 'หญิง',
    birthDateUnknown: false,
    birthDate: '',
    age: '',
    address: {
      houseNo: '',
      moo: '',
      soi: '',
      road: '',
      subDistrict: '',
      district: 'สะเดา',
      province: 'สงขลา',
      postalCode: '90120',
    },
    phone: '',
    emergencyContact: {
      name: '',
      phone: '',
      relationship: '',
      relationshipOther: '',
    },
    educationLevel: 'ประถมศึกษา',
    maritalStatus: 'โสด',
    hasChildren: false,
    children: [],
    householdMemberCount: 1,
    hasMainOccupation: true,
    mainOccupation: '',
    mainOccupationCategory: 'เกษตรกรรม',
    hasSecondaryOccupation: false,
    secondaryOccupation: '',
    learnerMonthlyIncome: 0,
    learnerIncomeSourceDetail: '',
    learnerMonthlyExpense: 0,
    learnerExpenseDetail: '',
    learnerDebt: 0,
    learnerDebtDetail: '',
    learnerHasSavings: false,
    learnerSavingsAmount: 0,
    householdMonthlyIncome: 0,
    householdIncomeSourceDetail: '',
    householdMonthlyExpense: 0,
    householdExpenseDetail: '',
    householdDebt: 0,
    householdDebtDetail: '',
    receivedAid2569: false,
    aidTypes: [],
    aidOther: '',
    hasDependents: false,
    dependentTypes: [],
    housingType: 'บ้านของตนเอง/เจ้าของบ้าน',
    housingTypeOther: '',
    learnerCharacteristic: 'แรงงานนอกระบบ',
    learnerDisabilityType: '',
    learnerDisabilityOther: '',
    learnerCharacteristicDetail: '',
    vulnerabilities: [],
    readinessLevel: 'พร้อม',
    vulnerabilityNarrative: '',
    onePlan: {
      finance: { currentSituation: '', developmentNeed: '', partners: [] },
      health: { currentSituation: '', developmentNeed: '', partners: [] },
      education: { currentSituation: '', developmentNeed: '', partners: [] },
      housing: { currentSituation: '', developmentNeed: '', partners: [] },
      welfare: { currentSituation: '', developmentNeed: '', partners: [] },
      occupationIncome: { currentSituation: '', developmentNeed: '', partners: [] },
      communitySocial: { currentSituation: '', developmentNeed: '', partners: [] },
    },
    interestedOccupationCategory: 'ค้าขาย',
    interestedOccupationDetail: '',
    careerDevelopmentNeeds: [],
    mentorName: '',
    partnerAgency: '',
    careerPlan: createEmptyCareerPlan(),
    hasHouseholdLink: false,
    linkedLearnerId: '',
    householdLinkRelation: '',
  };
}

export interface StaffDirectory {
  mentorsByUnit: Record<OperationalUnit, string[]>;
  surveyors: string[];
}

export function createEmptyStaffDirectory(): StaffDirectory {
  return {
    mentorsByUnit: {
      'ทม.ปาดังเบซาร์': [],
      'ทม.สะเดา': [],
      'อบต.ปริก': [],
      'อบต.สำนักแต้ว': [],
    },
    surveyors: [],
  };
}

function sanitizeNameList(list: unknown, maxItems: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 150);
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= maxItems) break;
  }
  return out.sort((a, b) => a.localeCompare(b, 'th'));
}

export function normalizeStaffDirectory(raw?: Partial<StaffDirectory> | null): StaffDirectory {
  const empty = createEmptyStaffDirectory();
  const rawMentors = (raw?.mentorsByUnit || {}) as Partial<Record<OperationalUnit, unknown>>;
  OPERATIONAL_UNITS.forEach((unit) => {
    empty.mentorsByUnit[unit] = sanitizeNameList(rawMentors[unit], 50);
  });
  empty.surveyors = sanitizeNameList(raw?.surveyors, 30);
  return empty;
}

export function mergeStaffDirectories(
  base: StaffDirectory,
  incoming: StaffDirectory
): StaffDirectory {
  const merged = createEmptyStaffDirectory();
  OPERATIONAL_UNITS.forEach((unit) => {
    merged.mentorsByUnit[unit] = sanitizeNameList(
      [...(base.mentorsByUnit[unit] || []), ...(incoming.mentorsByUnit[unit] || [])],
      50
    );
  });
  merged.surveyors = sanitizeNameList(
    [...(base.surveyors || []), ...(incoming.surveyors || [])],
    30
  );
  return merged;
}


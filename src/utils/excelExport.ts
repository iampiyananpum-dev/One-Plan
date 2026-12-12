import * as XLSX from 'xlsx';
import {
  CAREER_NEED_OPTIONS,
  OCCUPATION_CATEGORIES,
  ONE_PLAN_ASPECT_META,
  OPERATIONAL_UNITS,
  READINESS_LEVELS,
  SurveyRecord,
  TARGET_GROUP_LABELS,
  VULNERABILITY_OPTIONS,
  normalizeCareerPlan,
} from '../types/survey';
import {
  HouseholdUnit,
  formatLearnerFullName,
} from './householdGrouping';

export function exportSurveysToExcel(
  records: SurveyRecord[],
  filenamePrefix = 'รายงานสำรวจ_OnePlan_อ.สะเดา'
) {
  const active = records.filter((r) => !r.deleted);
  const wb = XLSX.utils.book_new();

  // 1. Sheet: สรุปข้อมูลสถานการณ์ครัวเรือนยากจนข้ามรุ่น 7 ด้าน (One Plan)
  const onePlanRows: (string | number)[][] = [
    ['สรุปข้อมูลสถานการณ์ครัวเรือนยากจนข้ามรุ่น 7 ด้าน (ใช้ข้อมูล One Plan) — อำเภอสะเดา จังหวัดสงขลา'],
    [`จำนวนครัวเรือนในรายงาน: ${active.length} ครัวเรือน | วันที่ส่งออก: ${new Date().toLocaleDateString('th-TH')}`],
    [],
    [
      'ผู้ร่วมเรียนรู้',
      'บริบทความเปราะบางและระดับความพร้อม',
      'ประเด็น (7 ด้าน)',
      'สถานการณ์ปัจจุบัน',
      'ความต้องการ / สิ่งที่ต้องพัฒนา',
    ],
  ];

  active.forEach((r) => {
    const prefix = r.titlePrefix === 'อื่นๆ' ? r.customTitlePrefix : r.titlePrefix;
    const learnerBlock = [
      `ชื่อ: ${prefix} ${r.fullName || '-'}`,
      `อายุ: ${r.age !== '' ? `${r.age} ปี` : '-'}`,
      `พื้นที่: ${r.operationalUnit} (ม.${r.address.moo || '-'} ต.${r.address.subDistrict || '-'} อ.สะเดา จ.สงขลา)`,
      `เบอร์โทร: ${r.phone || '-'}`,
      `อาชีพ: ${r.hasMainOccupation ? r.mainOccupation || r.mainOccupationCategory : 'ไม่มี'}`,
      `รายได้ผู้ร่วมเรียนรู้: ${r.learnerMonthlyIncome.toLocaleString()} บ./เดือน`,
      `สมาชิกครอบครัว: ${r.householdMemberCount} คน`,
    ].join('\n');

    const vulnBlock = [
      `ความพร้อม: [✓] ${r.readinessLevel}`,
      `ความเปราะบาง (สูงสุด 3 ข้อ):`,
      ...r.vulnerabilities.map((v, i) => `  ${i + 1}. ${v}`),
      r.vulnerabilityNarrative ? `\nอธิบาย: ${r.vulnerabilityNarrative}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    ONE_PLAN_ASPECT_META.forEach((aspect, index) => {
      const item = r.onePlan[aspect.key];
      const partnerNote =
        item.partners && item.partners.length > 0
          ? `\nภาคีที่ร่วมแก้ปัญหา: ${item.partners.join(', ')}`
          : '';
      onePlanRows.push([
        index === 0 ? learnerBlock : '',
        index === 0 ? vulnBlock : '',
        `${aspect.number}.${aspect.label}`,
        item.currentSituation || '-',
        `${item.developmentNeed || '-'}${partnerNote}`,
      ]);
    });
    onePlanRows.push(['', '', '', '', '']);
  });

  const wsOnePlan = XLSX.utils.aoa_to_sheet(onePlanRows);
  wsOnePlan['!cols'] = [
    { wch: 36 },
    { wch: 36 },
    { wch: 20 },
    { wch: 44 },
    { wch: 44 },
  ];
  XLSX.utils.book_append_sheet(wb, wsOnePlan, 'สรุป_OnePlan_7ด้าน');

  // 2. Sheet: ข้อมูลผู้ร่วมเรียนรู้ฉบับเต็ม
  const learnerHeader = [
    'ลำดับ',
    'หน่วยดำเนินการ',
    'ประเภทกลุ่มเป้าหมาย',
    'คำนำหน้า',
    'ชื่อ-สกุล',
    'เลขบัตรประชาชน/บัตรรัฐ',
    'ประเภทบัตร (กรณีไม่มีบัตร ปชช.)',
    'เพศ',
    'วัน/เดือน/ปีเกิด (พ.ศ.)',
    'อายุ (ปี)',
    'ลักษณะผู้ร่วมเรียนรู้ (ผู้ตอบแบบสำรวจ)',
    'ที่อยู่',
    'ลักษณะที่อยู่อาศัย',
    'เบอร์โทรศัพท์',
    'ผู้ติดต่อฉุกเฉิน',
    'ความสัมพันธ์ผู้ติดต่อ',
    'การศึกษา',
    'สถานภาพสมรส',
    'สมาชิกครัวเรือน (คน)',
    'ภาระพึ่งพิงในครัวเรือน',
    'มีบุตร',
    'บุตร 0-5 ปี',
    'บุตร 6-12 ปี',
    'บุตร 13-18 ปี',
    'บุตร 18+ ปี',
    'อาชีพหลัก',
    'หมวดอาชีพหลัก',
    'อาชีพเสริม',
    'รายได้ผู้ร่วมเรียนรู้/เดือน',
    'รายได้ผู้ร่วมเรียนรู้/ปี',
    'ที่มาของรายได้ผู้ร่วมเรียนรู้',
    'รายจ่ายผู้ร่วมเรียนรู้/เดือน',
    'รายจ่ายผู้ร่วมเรียนรู้/ปี',
    'รายละเอียดรายจ่ายผู้ร่วมเรียนรู้',
    'หนี้สินผู้ร่วมเรียนรู้',
    'รายละเอียดหนี้สินผู้ร่วมเรียนรู้',
    'มีเงินออม',
    'จำนวนเงินออม',
    'รายได้ครัวเรือน/เดือน',
    'รายได้ครัวเรือน/ปี',
    'ที่มาของรายได้ครัวเรือน',
    'รายจ่ายครัวเรือน/เดือน',
    'รายจ่ายครัวเรือน/ปี',
    'รายละเอียดรายจ่ายครัวเรือน',
    'หนี้สินรวมครัวเรือน',
    'รายละเอียดหนี้สินครัวเรือน',
    'ความช่วยเหลือปี 2569',
    'ความเปราะบาง (สูงสุด 3 ข้อ)',
    'ระดับความพร้อม',
    'อาชีพที่สนใจ',
    'ความต้องการพัฒนาเพิ่มเติม',
    'พี่เลี้ยง',
    'ภาคีหน่วยงาน',
  ];

  const learnerData = active.map((r, idx) => {
    const c0_5 = r.children.filter((c) => c.ageGroup === '0-5 ปี').length;
    const c6_12 = r.children.filter((c) => c.ageGroup === '6-12 ปี').length;
    const c13_18 = r.children.filter((c) => c.ageGroup === '13-18 ปี').length;
    const c18p = r.children.filter((c) => c.ageGroup === '18 ปีขึ้นไป').length;
    const prefix = r.titlePrefix === 'อื่นๆ' ? r.customTitlePrefix : r.titlePrefix;
    const addr = [
      r.address.houseNo,
      r.address.moo ? `หมู่ ${r.address.moo}` : '',
      r.address.soi ? `ซ.${r.address.soi}` : '',
      r.address.road ? `ถ.${r.address.road}` : '',
      r.address.subDistrict ? `ต.${r.address.subDistrict}` : '',
      `อ.${r.address.district || 'สะเดา'}`,
      `จ.${r.address.province || 'สงขลา'}`,
      r.address.postalCode,
    ]
      .filter(Boolean)
      .join(' ');

    const charLabel =
      r.learnerCharacteristic === 'ผู้พิการ' && r.learnerDisabilityType
        ? `ผู้พิการ (${r.learnerDisabilityType === 'อื่น ๆ' && r.learnerDisabilityOther ? r.learnerDisabilityOther : r.learnerDisabilityType})`
        : r.learnerCharacteristicDetail
          ? `${r.learnerCharacteristic} (${r.learnerCharacteristicDetail})`
          : r.learnerCharacteristic || '';

    const housingLabel =
      r.housingType === 'อื่น ๆ' && r.housingTypeOther
        ? `อื่น ๆ (${r.housingTypeOther})`
        : r.housingType || '';

    const dependentsLabel = r.hasDependents
      ? `มี (${(r.dependentTypes || []).join(', ')})`
      : 'ไม่มี';

    return [
      idx + 1,
      r.operationalUnit,
      TARGET_GROUP_LABELS[r.targetGroup],
      prefix,
      r.fullName,
      r.nationalId,
      r.hasNationalId ? '-' : r.govCardType,
      r.gender,
      r.birthDateUnknown ? 'ไม่ทราบ/จำไม่ได้' : r.birthDate,
      r.age === '' ? '' : Number(r.age),
      charLabel,
      addr,
      housingLabel,
      r.phone,
      `${r.emergencyContact.name} (${r.emergencyContact.phone})`,
      r.emergencyContact.relationship === 'อื่นๆ'
        ? r.emergencyContact.relationshipOther
        : r.emergencyContact.relationship,
      r.educationLevel,
      r.maritalStatus,
      r.householdMemberCount,
      dependentsLabel,
      r.hasChildren ? 'มี' : 'ไม่มี',
      c0_5,
      c6_12,
      c13_18,
      c18p,
      r.hasMainOccupation ? r.mainOccupation : 'ไม่มี',
      r.mainOccupationCategory,
      r.hasSecondaryOccupation ? r.secondaryOccupation : 'ไม่มี',
      r.learnerMonthlyIncome,
      r.learnerMonthlyIncome * 12,
      r.learnerIncomeSourceDetail,
      r.learnerMonthlyExpense,
      r.learnerMonthlyExpense * 12,
      r.learnerExpenseDetail,
      r.learnerDebt,
      r.learnerDebtDetail,
      r.learnerHasSavings ? 'มี' : 'ไม่มี',
      r.learnerSavingsAmount,
      r.householdMonthlyIncome,
      r.householdMonthlyIncome * 12,
      r.householdIncomeSourceDetail,
      r.householdMonthlyExpense,
      r.householdMonthlyExpense * 12,
      r.householdExpenseDetail,
      r.householdDebt,
      r.householdDebtDetail,
      r.receivedAid2569 ? [...r.aidTypes, r.aidOther].filter(Boolean).join(', ') : 'ไม่เคย',
      r.vulnerabilities.join(', '),
      r.readinessLevel,
      `${r.interestedOccupationCategory}${r.interestedOccupationDetail ? `: ${r.interestedOccupationDetail}` : ''}`,
      r.careerDevelopmentNeeds.join(', '),
      r.mentorName,
      r.partnerAgency,
    ];
  });

  const wsLearners = XLSX.utils.aoa_to_sheet([learnerHeader, ...learnerData]);
  wsLearners['!cols'] = learnerHeader.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, wsLearners, 'ข้อมูลผู้ร่วมเรียนรู้');

  // 3. Sheet: สถานการณ์บุตรรายบุคคล (ไม่ระบุชื่อ)
  const childHeader = [
    'ลำดับผู้ร่วมเรียนรู้',
    'ชื่อ-สกุลผู้ปกครอง/ผู้ร่วมเรียนรู้',
    'พื้นที่ดำเนินงาน',
    'บุตรคนที่',
    'เพศ',
    'อายุ (ปี)',
    'ช่วงอายุ',
    'สถานะการศึกษา',
    'ระดับการศึกษา/รายละเอียด',
    'สถานการณ์รายบุคคล',
    'ความต้องการช่วยเหลือ',
  ];
  const childRows: (string | number)[][] = [];
  active.forEach((r, pIdx) => {
    r.children.forEach((c, cIdx) => {
      childRows.push([
        pIdx + 1,
        r.fullName,
        r.operationalUnit,
        cIdx + 1,
        c.gender,
        c.age === '' ? '' : Number(c.age),
        c.ageGroup,
        c.educationStatus,
        c.educationLevelDetail,
        c.situation,
        c.needsSupport,
      ]);
    });
  });
  const wsChildren = XLSX.utils.aoa_to_sheet([childHeader, ...childRows]);
  wsChildren['!cols'] = childHeader.map(() => ({ wch: 24 }));
  XLSX.utils.book_append_sheet(wb, wsChildren, 'สถานการณ์บุตรรายบุคคล');

  // 4. Sheet: สรุปภาพรวม Dashboard
  const totalMembers = active.reduce((s, r) => s + (r.householdMemberCount || 0), 0);
  const summaryRows: (string | number)[][] = [
    ['รายงานสรุปข้อมูล Dashboard หน่วยจัดการเรียนรู้ อำเภอสะเดา จังหวัดสงขลา'],
    ['จำนวนผู้ร่วมเรียนรู้ทั้งหมด (คน)', active.length],
    ['จำนวนสมาชิกครัวเรือนรวม (คน)', totalMembers],
    [],
    ['1. จำแนกตามประเภทกลุ่มเป้าหมาย', 'จำนวน (คน)'],
    [
      TARGET_GROUP_LABELS.general_underprivileged,
      active.filter((r) => r.targetGroup === 'general_underprivileged').length,
    ],
    [
      TARGET_GROUP_LABELS.eef_scholarship_household,
      active.filter((r) => r.targetGroup === 'eef_scholarship_household').length,
    ],
    [],
    ['2. จำแนกตามพื้นที่ดำเนินงาน (อ.สะเดา จ.สงขลา)', 'จำนวน (คน)'],
    ...OPERATIONAL_UNITS.map((unit) => [
      unit,
      active.filter((r) => r.operationalUnit === unit).length,
    ]),
    [],
    ['3. ลักษณะความเปราะบางและการด้อยโอกาส (เลือกได้สูงสุด 3 ข้อ)', 'จำนวน (คน)'],
    ...VULNERABILITY_OPTIONS.map((v) => [
      v,
      active.filter((r) => r.vulnerabilities.includes(v)).length,
    ]),
    [],
    ['4. ประเภทอาชีพที่สนใจ / พัฒนา', 'จำนวน (คน)'],
    ...OCCUPATION_CATEGORIES.map((cat) => [
      cat,
      active.filter((r) => r.interestedOccupationCategory === cat).length,
    ]),
    [],
    ['ความต้องการเพิ่มเติมด้านอาชีพ', 'จำนวน (คน)'],
    ...CAREER_NEED_OPTIONS.map((need) => [
      need,
      active.filter((r) => r.careerDevelopmentNeeds.includes(need)).length,
    ]),
    [],
    ['5. จำแนกความพร้อมของผู้ร่วมเรียนรู้', 'จำนวน (คน)'],
    ...READINESS_LEVELS.map((lvl) => [
      lvl,
      active.filter((r) => r.readinessLevel === lvl).length,
    ]),
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 52 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปภาพรวม_Dashboard');

  // 5. Sheet: แผนพัฒนาอาชีพและแผนพัฒนาธุรกิจ (3 ส่วน)
  const careerHeader = [
    'ลำดับ',
    'ชื่อ-สกุลผู้ร่วมเรียนรู้',
    'หน่วยดำเนินการ',
    'เบอร์โทร',
    'อาชีพหลักปัจจุบัน',
    'ส่วนที่ 1: อาชีพสำหรับการพัฒนาและสร้างรายได้ (พร้อมรายละเอียด)',
    'ส่วนที่ 2: ทุนหรือทรัพยากรที่มีอยู่เดิม (พร้อมรายละเอียด)',
    'ส่วนที่ 3: ความต้องการพัฒนาอาชีพ ทักษะ และรายได้ (พร้อมรายละเอียด)',
    'สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจ',
  ];
  const formatSelList = (
    list: ReturnType<typeof normalizeCareerPlan>['desiredOccupations']
  ) =>
    list.length === 0
      ? '-'
      : list
          .map(
            (x) =>
              `• [${x.category}] ${x.item}${x.detail ? ` (${x.detail})` : ''}`
          )
          .join('\n');

  const careerRows = active.map((r, idx) => {
    const cp = normalizeCareerPlan(r.careerPlan);
    const prefix = r.titlePrefix === 'อื่นๆ' ? r.customTitlePrefix : r.titlePrefix;
    return [
      idx + 1,
      `${prefix} ${r.fullName}`,
      r.operationalUnit,
      r.phone,
      r.hasMainOccupation ? r.mainOccupation || r.mainOccupationCategory : 'ไม่มี',
      formatSelList(cp.desiredOccupations),
      formatSelList(cp.existingCapitals),
      formatSelList(cp.developmentNeeds),
      cp.businessGoalSummary || '-',
    ];
  });
  const wsCareer = XLSX.utils.aoa_to_sheet([careerHeader, ...careerRows]);
  wsCareer['!cols'] = [
    { wch: 8 },
    { wch: 24 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 48 },
    { wch: 48 },
    { wch: 48 },
    { wch: 38 },
  ];
  XLSX.utils.book_append_sheet(wb, wsCareer, 'แผนพัฒนาอาชีพ_ธุรกิจ');

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${filenamePrefix}_${dateStamp}.xlsx`);
}

export function exportHouseholdsToExcel(
  households: HouseholdUnit[],
  filenamePrefix = 'รายงานข้อมูลระดับครัวเรือน_อ.สะเดา'
) {
  const wb = XLSX.utils.book_new();
  const header = [
    'ลำดับครัวเรือน',
    'ประเภทการเชื่อมโยง',
    'ความสัมพันธ์คู่เชื่อมโยง',
    'หน่วยดำเนินการ',
    'ที่อยู่',
    'จำนวนสมาชิกในครัวเรือน (คน)',
    'ผู้ร่วมเรียนรู้คนที่ 1',
    'เบอร์โทรคนที่ 1',
    'อาชีพ & รายได้ส่วนตัวคนที่ 1',
    'ผู้ร่วมเรียนรู้คนที่ 2 (ถ้ามี)',
    'เบอร์โทรคนที่ 2',
    'อาชีพ & รายได้ส่วนตัวคนที่ 2',
    'รายได้รวมครัวเรือน/เดือน',
    'รายได้รวมครัวเรือน/ปี',
    'รายจ่ายรวมครัวเรือน/เดือน',
    'หนี้สินรวมครัวเรือน',
    'ความเปราะบางในครัวเรือน',
    'แผนพัฒนาอาชีพในครัวเรือน',
  ];

  const rows = households.map((hh, idx) => {
    const a = hh.memberA;
    const b = hh.memberB;
    const addr = [
      a.address.houseNo,
      a.address.moo ? `หมู่ ${a.address.moo}` : '',
      a.address.subDistrict ? `ต.${a.address.subDistrict}` : '',
      `อ.${a.address.district || 'สะเดา'}`,
      `จ.${a.address.province || 'สงขลา'}`,
    ]
      .filter(Boolean)
      .join(' ');

    const careerText = [a, ...(b ? [b] : [])]
      .map((p) => {
        const cp = normalizeCareerPlan(p.careerPlan);
        if (cp.desiredOccupations.length === 0) return '';
        return `[${formatLearnerFullName(p)}]: ${cp.desiredOccupations
          .map((x) => (x.detail ? `${x.item} (${x.detail})` : x.item))
          .join(', ')}`;
      })
      .filter(Boolean)
      .join('\n');

    return [
      idx + 1,
      hh.isLinkedPair ? 'เชื่อมโยง 2 ผู้ร่วมเรียนรู้' : 'ครัวเรือนเดี่ยว 1 คน',
      hh.relationLabel || '-',
      hh.operationalUnit,
      addr || '-',
      hh.householdMemberCount,
      formatLearnerFullName(a),
      a.phone || '-',
      `${a.hasMainOccupation ? a.mainOccupation || a.mainOccupationCategory : 'ไม่มี'} (${a.learnerMonthlyIncome.toLocaleString()} บ./ด.)`,
      b ? formatLearnerFullName(b) : '-',
      b ? b.phone || '-' : '-',
      b
        ? `${b.hasMainOccupation ? b.mainOccupation || b.mainOccupationCategory : 'ไม่มี'} (${b.learnerMonthlyIncome.toLocaleString()} บ./ด.)`
        : '-',
      hh.householdMonthlyIncome,
      hh.householdMonthlyIncome * 12,
      hh.householdMonthlyExpense,
      hh.householdDebt,
      hh.vulnerabilities.join(', ') || '-',
      careerText || '-',
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  ws['!cols'] = header.map((_, i) => ({
    wch: i >= 16 ? 40 : i === 4 ? 32 : 22,
  }));
  XLSX.utils.book_append_sheet(wb, ws, 'รายงานระดับครัวเรือน');

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${filenamePrefix}_${dateStamp}.xlsx`);
}

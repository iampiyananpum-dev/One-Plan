import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  VerticalMergeType,
  WidthType,
} from 'docx';
import {
  ONE_PLAN_ASPECT_META,
  READINESS_LEVELS,
  SurveyRecord,
  normalizeCareerPlan,
} from '../types/survey';
import {
  HouseholdUnit,
  formatLearnerFullName,
} from './householdGrouping';

const FONT_THAI = 'TH SarabunPSK';

function pLine(text: string, opts?: { bold?: boolean; color?: string; size?: number; spacingAfter?: number }) {
  return new Paragraph({
    spacing: { after: opts?.spacingAfter ?? 60 },
    children: [
      new TextRun({
        text,
        bold: opts?.bold ?? false,
        color: opts?.color,
        size: opts?.size ?? 24, // 12pt (24 half-points)
        font: FONT_THAI,
      }),
    ],
  });
}

function pLabeled(label: string, value: string) {
  return new Paragraph({
    spacing: { after: 60 },
    children: [
      new TextRun({
        text: `${label} `,
        bold: true,
        size: 24,
        font: FONT_THAI,
      }),
      new TextRun({
        text: value,
        size: 24,
        font: FONT_THAI,
      }),
    ],
  });
}

const CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '475569' },
};

const CELL_MARGINS = {
  top: 80,
  bottom: 80,
  left: 110,
  right: 110,
};

export async function exportOnePlanToWord(
  records: SurveyRecord[],
  filenamePrefix = 'รายงาน_OnePlan_7ด้าน_อ.สะเดา'
) {
  const active = records.filter((r) => !r.deleted);
  if (active.length === 0) return;

  const sections = active.map((record) => {
    const prefix =
      record.titlePrefix === 'อื่นๆ'
        ? record.customTitlePrefix
        : record.titlePrefix;

    const addrLine = [
      record.address.houseNo,
      record.address.moo ? `ม.${record.address.moo}` : '',
      record.address.subDistrict ? `ต.${record.address.subDistrict}` : '',
      record.operationalUnit,
    ]
      .filter(Boolean)
      .join(' ');

    const charDetail =
      record.learnerCharacteristic === 'ผู้พิการ' && record.learnerDisabilityType
        ? ` (${record.learnerDisabilityType})`
        : record.learnerCharacteristicDetail
          ? ` (${record.learnerCharacteristicDetail})`
          : '';

    const housingLabel =
      record.housingType === 'อื่น ๆ' && record.housingTypeOther
        ? record.housingTypeOther
        : record.housingType;

    // Leftmost column paragraphs (NO household income, NO partner agencies)
    const learnerParagraphs: Paragraph[] = [
      pLabeled('ชื่อ:', `${prefix} ${record.fullName || '-'}`),
      ...(record.learnerCharacteristic
        ? [
            pLabeled(
              'ลักษณะผู้ร่วมเรียนรู้:',
              `${record.learnerCharacteristic}${charDetail}`
            ),
          ]
        : []),
      pLabeled('อายุ:', record.age !== '' ? `${record.age} ปี` : '-'),
      pLabeled('ที่อยู่:', addrLine || '-'),
      ...(housingLabel ? [pLabeled('ที่อยู่อาศัย:', housingLabel)] : []),
      pLabeled('เบอร์โทร:', record.phone || '-'),
      pLabeled(
        'อาชีพหลัก:',
        record.hasMainOccupation
          ? record.mainOccupation || record.mainOccupationCategory
          : 'ไม่มี'
      ),
      ...(record.hasSecondaryOccupation && record.secondaryOccupation
        ? [pLabeled('อาชีพเสริม:', record.secondaryOccupation)]
        : []),
      pLabeled(
        'รายได้ผู้ร่วมเรียนรู้:',
        record.learnerMonthlyIncome > 0
          ? `${record.learnerMonthlyIncome.toLocaleString()} บ./ด.`
          : 'ไม่มี'
      ),
      pLabeled('สมาชิกครอบครัว:', `${record.householdMemberCount} คน`),
      ...(record.mentorName ? [pLabeled('พี่เลี้ยง:', record.mentorName)] : []),
    ];

    // Second column paragraphs (Vulnerability context & readiness)
    const vulnParagraphs: Paragraph[] = [
      ...READINESS_LEVELS.map((lvl) => {
        const checked = record.readinessLevel === lvl;
        return pLine(`${checked ? '[✓]' : '[ ]'} ${lvl}`, {
          bold: checked,
          spacingAfter: 40,
        });
      }),
      pLine('ความเปราะบาง (สูงสุด 3 ข้อ):', { bold: true, spacingAfter: 40 }),
      ...(record.vulnerabilities.length === 0
        ? [pLine('- ยังไม่ระบุ -', { color: '64748B' })]
        : record.vulnerabilities.map((v) =>
            pLine(`• ${v}`, { color: 'BE123C', spacingAfter: 40 })
          )),
      ...(record.hasDependents &&
      record.dependentTypes &&
      record.dependentTypes.length > 0
        ? [
            pLine('ภาระพึ่งพิงในครัวเรือน:', { bold: true, spacingAfter: 40 }),
            ...record.dependentTypes.map((d) =>
              pLine(`• ${d}`, { spacingAfter: 40 })
            ),
          ]
        : []),
      ...(record.vulnerabilityNarrative
        ? [
            pLine('อธิบายบริบท:', { bold: true, spacingAfter: 40 }),
            pLine(record.vulnerabilityNarrative, { spacingAfter: 60 }),
          ]
        : []),
      ...(record.hasChildren && record.children.length > 0
        ? [
            pLine(`สถานการณ์บุตร (${record.children.length} คน):`, {
              bold: true,
              spacingAfter: 40,
            }),
            ...record.children.map((c, ci) =>
              pLine(
                `• บุตรคนที่ ${ci + 1} (${c.gender}, ${
                  c.age !== '' ? `${c.age} ปี` : c.ageGroup
                }): ${c.educationStatus} — ${c.situation || '-'}`,
                { spacingAfter: 40 }
              )
            ),
          ]
        : []),
    ];

    const headerRow = new TableRow({
      tableHeader: true,
      children: [
        { label: 'ผู้ร่วมเรียนรู้', width: 19 },
        { label: 'บริบทความเปราะบาง', width: 21 },
        { label: 'ประเด็น', width: 14 },
        { label: 'สถานการณ์ปัจจุบัน', width: 23 },
        { label: 'ความต้องการ / สิ่งที่ต้องพัฒนา และภาคี', width: 23 },
      ].map(
        (col) =>
          new TableCell({
            width: { size: col.width, type: WidthType.PERCENTAGE },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            shading: { fill: 'F8FAFC', type: ShadingType.CLEAR },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: col.label,
                    bold: true,
                    size: 26,
                    font: FONT_THAI,
                  }),
                ],
              }),
            ],
          })
      ),
    });

    const aspectRows = ONE_PLAN_ASPECT_META.map((aspect, idx) => {
      const item = record.onePlan[aspect.key];
      const partners = (item.partners || []).filter(Boolean);

      const rightCellParagraphs: Paragraph[] = [
        pLine(item.developmentNeed || '-', { spacingAfter: partners.length > 0 ? 60 : 40 }),
        ...(partners.length > 0
          ? [
              pLabeled('ภาคี:', partners.join(', ')),
            ]
          : []),
      ];

      return new TableRow({
        children: [
          new TableCell({
            width: { size: 19, type: WidthType.PERCENTAGE },
            verticalMerge:
              idx === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: idx === 0 ? learnerParagraphs : [pLine('')],
          }),
          new TableCell({
            width: { size: 21, type: WidthType.PERCENTAGE },
            verticalMerge:
              idx === 0 ? VerticalMergeType.RESTART : VerticalMergeType.CONTINUE,
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: idx === 0 ? vulnParagraphs : [pLine('')],
          }),
          new TableCell({
            width: { size: 14, type: WidthType.PERCENTAGE },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            shading: { fill: 'F8FAFC', type: ShadingType.CLEAR },
            verticalAlign: VerticalAlign.TOP,
            children: [
              pLine(`${aspect.number}.${aspect.label}`, { bold: true }),
            ],
          }),
          new TableCell({
            width: { size: 23, type: WidthType.PERCENTAGE },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: [pLine(item.currentSituation || '-')],
          }),
          new TableCell({
            width: { size: 23, type: WidthType.PERCENTAGE },
            borders: CELL_BORDERS,
            margins: CELL_MARGINS,
            verticalAlign: VerticalAlign.TOP,
            children: rightCellParagraphs,
          }),
        ],
      });
    });

    const table = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [headerRow, ...aspectRows],
    });

    const titleBanner = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              shading: { fill: 'FCE8D5', type: ShadingType.CLEAR },
              children: [
                new Paragraph({
                  spacing: { after: 20 },
                  children: [
                    new TextRun({
                      text: 'สรุปข้อมูลสถานการณ์ครัวเรือนยากจนข้ามรุ่น 7 ด้าน ใช้ข้อมูล One Plan',
                      bold: true,
                      size: 32, // 16pt
                      font: FONT_THAI,
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `หน่วยดำเนินการ: ${record.operationalUnit} อำเภอสะเดา จังหวัดสงขลา`,
                      size: 24,
                      font: FONT_THAI,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    return {
      properties: {
        page: {
          size: { orientation: PageOrientation.LANDSCAPE },
          margin: { top: 720, bottom: 720, left: 720, right: 720 },
        },
      },
      children: [titleBanner, table],
    };
  });

  const doc = new Document({ sections });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateTag}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportCareerPlanToWord(
  records: SurveyRecord[],
  filenamePrefix = 'แผนอาชีพ_พัฒนาธุรกิจ_อ.สะเดา'
) {
  const active = records.filter((r) => !r.deleted);
  if (active.length === 0) return;

  const sections = active.map((record) => {
    const cp = normalizeCareerPlan(record.careerPlan);
    const prefix =
      record.titlePrefix === 'อื่นๆ'
        ? record.customTitlePrefix
        : record.titlePrefix;

    const addrLine = [
      record.address.houseNo,
      record.address.moo ? `ม.${record.address.moo}` : '',
      record.address.subDistrict ? `ต.${record.address.subDistrict}` : '',
      record.operationalUnit,
    ]
      .filter(Boolean)
      .join(' ');

    const buildSectionBlock = (
      title: string,
      items: ReturnType<typeof normalizeCareerPlan>['desiredOccupations']
    ): Paragraph[] => {
      if (items.length === 0) {
        return [
          pLine(title, { bold: true, size: 26, spacingAfter: 40 }),
          pLine('- ยังไม่ระบุ -', { color: '64748B', spacingAfter: 80 }),
        ];
      }
      const grouped = new Map<string, typeof items>();
      items.forEach((it) => {
        const arr = grouped.get(it.category) || [];
        arr.push(it);
        grouped.set(it.category, arr);
      });
      const out: Paragraph[] = [
        pLine(title, { bold: true, size: 26, spacingAfter: 40 }),
      ];
      grouped.forEach((groupItems, cat) => {
        out.push(pLine(cat, { bold: true, color: '0D5C63', spacingAfter: 30 }));
        groupItems.forEach((it) => {
          out.push(
            pLine(
              `• ${it.item}${it.detail ? ` — รายละเอียด: ${it.detail}` : ''}`,
              { spacingAfter: 30 }
            )
          );
        });
      });
      return out;
    };

    const banner = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 100, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: { top: 100, bottom: 100, left: 140, right: 140 },
              shading: { fill: 'E6F4F1', type: ShadingType.CLEAR },
              children: [
                new Paragraph({
                  spacing: { after: 20 },
                  children: [
                    new TextRun({
                      text: 'แผนอาชีพและแผนพัฒนาธุรกิจ (รายบุคคล / รายครัวเรือน)',
                      bold: true,
                      size: 30,
                      font: FONT_THAI,
                    }),
                  ],
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `ผู้ร่วมเรียนรู้: ${prefix} ${record.fullName || '-'} | หน่วยดำเนินการ: ${record.operationalUnit} อ.สะเดา จ.สงขลา | โทร: ${record.phone || '-'}`,
                      size: 24,
                      font: FONT_THAI,
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

    const profileTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              children: [
                pLabeled('ที่อยู่:', addrLine || '-'),
                pLabeled(
                  'อาชีพหลักปัจจุบัน:',
                  record.hasMainOccupation
                    ? record.mainOccupation || record.mainOccupationCategory
                    : 'ไม่มี'
                ),
                pLabeled('ระดับความพร้อม:', `กลุ่ม${record.readinessLevel}`),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              children: [
                pLabeled(
                  'รายได้ผู้ร่วมเรียนรู้:',
                  `${record.learnerMonthlyIncome.toLocaleString()} บ./ด.`
                ),
                pLabeled('สมาชิกครอบครัว:', `${record.householdMemberCount} คน`),
                pLabeled('พี่เลี้ยง:', record.mentorName || '-'),
              ],
            }),
          ],
        }),
      ],
    });

    const planTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          tableHeader: true,
          children: [
            'ส่วนที่ 1. อาชีพที่ต้องการพัฒนาและสร้างรายได้',
            'ส่วนที่ 2. ทุนหรือทรัพยากรที่มีอยู่เดิม',
            'ส่วนที่ 3. ความต้องการพัฒนาอาชีพ ทักษะ และรายได้',
          ].map(
            (hdr) =>
              new TableCell({
                width: { size: 33, type: WidthType.PERCENTAGE },
                borders: CELL_BORDERS,
                margins: CELL_MARGINS,
                shading: { fill: 'F8FAFC', type: ShadingType.CLEAR },
                children: [pLine(hdr, { bold: true, size: 25 })],
              })
          ),
        }),
        new TableRow({
          children: [
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              verticalAlign: VerticalAlign.TOP,
              children: buildSectionBlock(
                `เลือก ${cp.desiredOccupations.length} รายการ`,
                cp.desiredOccupations
              ),
            }),
            new TableCell({
              width: { size: 33, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              verticalAlign: VerticalAlign.TOP,
              children: buildSectionBlock(
                `เลือก ${cp.existingCapitals.length} รายการ`,
                cp.existingCapitals
              ),
            }),
            new TableCell({
              width: { size: 34, type: WidthType.PERCENTAGE },
              borders: CELL_BORDERS,
              margins: CELL_MARGINS,
              verticalAlign: VerticalAlign.TOP,
              children: buildSectionBlock(
                `เลือก ${cp.developmentNeeds.length} รายการ`,
                cp.developmentNeeds
              ),
            }),
          ],
        }),
      ],
    });

    return {
      properties: {
        page: {
          size: { orientation: PageOrientation.LANDSCAPE },
          margin: { top: 720, bottom: 720, left: 720, right: 720 },
        },
      },
      children: [
        banner,
        profileTable,
        planTable,
        ...(cp.businessGoalSummary
          ? [
              pLine('สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจ:', {
                bold: true,
                size: 26,
                spacingAfter: 40,
              }),
              ...cp.businessGoalSummary
                .split(/\r?\n/)
                .filter((line) => line.trim() !== '')
                .map((line) => pLine(line)),
            ]
          : []),
      ],
    };
  });

  const doc = new Document({ sections });
  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateTag}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportHouseholdsToWord(
  households: HouseholdUnit[],
  filenamePrefix = 'รายงานข้อมูลระดับครัวเรือน_อ.สะเดา'
) {
  if (households.length === 0) return;

  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      { label: 'ลำดับครัวเรือน', width: 12 },
      { label: 'ผู้ร่วมเรียนรู้ในครัวเรือน (ไม่เกิน 2 คน)', width: 28 },
      { label: 'ข้อมูลการเงินและความเปราะบางระดับครัวเรือน', width: 26 },
      { label: 'ความต้องการพัฒนา (One Plan & แผนอาชีพ)', width: 34 },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.width, type: WidthType.PERCENTAGE },
          borders: CELL_BORDERS,
          margins: CELL_MARGINS,
          shading: { fill: 'F8FAFC', type: ShadingType.CLEAR },
          children: [pLine(col.label, { bold: true, size: 24 })],
        })
    ),
  });

  const rows = households.map((hh, idx) => {
    const learners = hh.memberB ? [hh.memberA, hh.memberB] : [hh.memberA];
    const addr = [
      hh.memberA.address.houseNo,
      hh.memberA.address.moo ? `ม.${hh.memberA.address.moo}` : '',
      hh.memberA.address.subDistrict ? `ต.${hh.memberA.address.subDistrict}` : '',
      hh.operationalUnit,
    ]
      .filter(Boolean)
      .join(' ');

    const col1: Paragraph[] = [
      pLine(`ครัวเรือนที่ ${idx + 1}`, { bold: true }),
      pLine(
        hh.isLinkedPair
          ? `เชื่อมโยง 2 คน${hh.relationLabel ? ` (${hh.relationLabel})` : ''}`
          : 'เดี่ยว (1 คน)',
        { color: '0D5C63', bold: hh.isLinkedPair }
      ),
      pLine(addr || '-'),
      pLabeled('สมาชิก:', `${hh.householdMemberCount} คน`),
    ];

    const col2: Paragraph[] = learners.flatMap((person, pIdx) => [
      pLine(`คนที่ ${pIdx + 1}: ${formatLearnerFullName(person)}`, { bold: true }),
      pLine(
        `อายุ ${person.age !== '' ? `${person.age} ปี` : '-'} | โทร ${person.phone || '-'} | กลุ่ม${person.readinessLevel}`
      ),
      pLine(
        `อาชีพ: ${person.hasMainOccupation ? person.mainOccupation || person.mainOccupationCategory : 'ไม่มี'} | รายได้ส่วนตัว ${person.learnerMonthlyIncome.toLocaleString()} บ./ด.`
      ),
    ]);

    const col3: Paragraph[] = [
      pLabeled('รายได้ครัวเรือน:', `${hh.householdMonthlyIncome.toLocaleString()} บ./ด.`),
      pLabeled('รายจ่ายครัวเรือน:', `${hh.householdMonthlyExpense.toLocaleString()} บ./ด.`),
      pLabeled('หนี้สินรวม:', `${hh.householdDebt.toLocaleString()} บ.`),
      pLine('ความเปราะบาง:', { bold: true }),
      ...(hh.vulnerabilities.length === 0
        ? [pLine('- ไม่ระบุ -', { color: '64748B' })]
        : hh.vulnerabilities.map((v) => pLine(`• ${v}`, { color: 'BE123C' }))),
    ];

    const col4: Paragraph[] = learners.flatMap((person) => {
      const cp = normalizeCareerPlan(person.careerPlan);
      const needs = ONE_PLAN_ASPECT_META.filter((m) =>
        person.onePlan[m.key].developmentNeed.trim()
      ).map((m) => `${m.label}: ${person.onePlan[m.key].developmentNeed}`);
      const list: Paragraph[] = [pLine(`[${formatLearnerFullName(person)}]`, { bold: true })];
      if (cp.desiredOccupations.length > 0) {
        list.push(
          pLabeled(
            'แผนอาชีพ:',
            cp.desiredOccupations.map((x) => (x.detail ? `${x.item} (${x.detail})` : x.item)).join(', ')
          )
        );
      }
      if (cp.developmentNeeds.length > 0) {
        list.push(
          pLabeled(
            'สิ่งที่ต้องการพัฒนา:',
            cp.developmentNeeds.map((x) => (x.detail ? `${x.item} (${x.detail})` : x.item)).join(', ')
          )
        );
      }
      if (needs.length > 0) {
        list.push(pLabeled('One Plan:', needs.join(' | ')));
      }
      return list;
    });

    return new TableRow({
      children: [
        new TableCell({ width: { size: 12, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, margins: CELL_MARGINS, verticalAlign: VerticalAlign.TOP, children: col1 }),
        new TableCell({ width: { size: 28, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, margins: CELL_MARGINS, verticalAlign: VerticalAlign.TOP, children: col2 }),
        new TableCell({ width: { size: 26, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, margins: CELL_MARGINS, verticalAlign: VerticalAlign.TOP, children: col3 }),
        new TableCell({ width: { size: 34, type: WidthType.PERCENTAGE }, borders: CELL_BORDERS, margins: CELL_MARGINS, verticalAlign: VerticalAlign.TOP, children: col4 }),
      ],
    });
  });

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { orientation: PageOrientation.LANDSCAPE },
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          pLine('รายงานข้อมูลระดับครัวเรือน (ไม่นับซ้ำรายบุคคล) — อำเภอสะเดา จังหวัดสงขลา', {
            bold: true,
            size: 32,
            spacingAfter: 60,
          }),
          pLine(
            `จำนวนครัวเรือนทั้งหมด ${households.length} ครัวเรือน (เชื่อมโยง 2 คน: ${households.filter((h) => h.isLinkedPair).length} ครัวเรือน · เดี่ยว: ${households.filter((h) => !h.isLinkedPair).length} ครัวเรือน)`,
            { spacingAfter: 120 }
          ),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [headerRow, ...rows],
          }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateTag}.docx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

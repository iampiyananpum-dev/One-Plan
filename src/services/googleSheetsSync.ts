import {
  ONE_PLAN_ASPECT_META,
  SurveyRecord,
  TARGET_GROUP_LABELS,
  generateCareerPlanSummary,
  normalizeCareerPlan,
} from '../types/survey';
import { getAccessToken, clearAccessToken } from './googleAuth';
import { SheetConnectionConfig } from './offlineStorage';

const SHEET_TAB_SURVEYS = 'ข้อมูลผู้ร่วมเรียนรู้';
const SHEET_TAB_ONEPLAN = 'OnePlan_7ด้าน';
const SHEET_TAB_CHILDREN = 'สถานการณ์บุตรรายบุคคล';
const SHEET_TAB_CAREERPLAN = 'แผนพัฒนาอาชีพ';

export function extractSpreadsheetId(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) return match[1];
  return trimmed;
}

const DEFAULT_FETCH_TIMEOUT_MS = 20000;

async function sheetsFetch(url: string, options: RequestInit = {}) {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('AUTH_REQUIRED');
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), DEFAULT_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    if (res.status === 401) {
      clearAccessToken();
      throw new Error('AUTH_EXPIRED');
    }
    if (!res.ok) {
      const errBody = await res.text();
      if (res.status === 404) {
        throw new Error('ไม่พบไฟล์ Google Sheet นี้ (อาจถูกลบหรือย้ายไปถังขยะแล้ว)');
      }
      throw new Error(`Google Sheets API Error (${res.status}): ${errBody}`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('การเชื่อมต่อ Google Sheets ใช้เวลานานเกินกำหนด กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function findExistingAppSpreadsheets(): Promise<
  Array<{ id: string; name: string; modifiedTime: string; webViewLink?: string }>
> {
  const query = encodeURIComponent(
    "mimeType='application/vnd.google-apps.spreadsheet' and trashed=false"
  );
  const data = await sheetsFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime,webViewLink)&orderBy=modifiedTime desc&pageSize=30`
  );
  return data.files || [];
}

export async function trashSpreadsheetFile(spreadsheetId: string): Promise<void> {
  const id = extractSpreadsheetId(spreadsheetId);
  if (!id) throw new Error('รหัสสเปรดชีตไม่ถูกต้อง');
  try {
    await sheetsFetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ trashed: true }),
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('403')) {
      throw new Error(
        'ไม่สามารถลบไฟล์นี้จากแอปได้ เนื่องจากไม่ได้ถูกสร้างจากระบบนี้ (สามารถลบได้โดยตรงใน Google Drive)'
      );
    }
    throw err;
  }
}

export async function createDatabaseSpreadsheet(
  title: string
): Promise<SheetConnectionConfig> {
  const payload = {
    properties: {
      title: title || 'ฐานข้อมูลสำรวจผู้ร่วมเรียนรู้_OnePlan_อ.สะเดา',
      locale: 'th_TH',
    },
    sheets: [
      { properties: { title: SHEET_TAB_SURVEYS, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TAB_ONEPLAN, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TAB_CHILDREN, gridProperties: { frozenRowCount: 1 } } },
      { properties: { title: SHEET_TAB_CAREERPLAN, gridProperties: { frozenRowCount: 1 } } },
    ],
  };

  const created = await sheetsFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    autoSyncConsent: true,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function verifyAndEnsureSpreadsheetTabs(
  spreadsheetIdOrUrl: string
): Promise<SheetConnectionConfig> {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  const meta = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=properties.title,spreadsheetUrl,sheets.properties`
  );

  const existingTitles: string[] = (meta.sheets || []).map(
    (s: { properties: { title: string } }) => s.properties.title
  );

  const neededTabs = [
    SHEET_TAB_SURVEYS,
    SHEET_TAB_ONEPLAN,
    SHEET_TAB_CHILDREN,
    SHEET_TAB_CAREERPLAN,
  ];
  const requests = neededTabs
    .filter((t) => !existingTitles.includes(t))
    .map((title) => ({
      addSheet: {
        properties: {
          title,
          gridProperties: { frozenRowCount: 1 },
        },
      },
    }));

  if (requests.length > 0) {
    await sheetsFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );
  }

  return {
    spreadsheetId,
    spreadsheetTitle: meta.properties?.title || 'Google Sheet ฐานข้อมูล',
    spreadsheetUrl:
      meta.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    autoSyncConsent: true,
  };
}

function buildSurveyRows(records: SurveyRecord[]): (string | number)[][] {
  const header = [
    'รหัสอ้างอิง (ID)',
    'อัปเดตล่าสุด',
    'หน่วยดำเนินการ',
    'ประเภทกลุ่มเป้าหมาย',
    'คำนำหน้า',
    'ชื่อ-สกุล',
    'เลขบัตรประชาชน/บัตรรัฐ',
    'เพศ',
    'วัน/เดือน/ปีเกิด (พ.ศ.)',
    'อายุ (ปี)',
    'ลักษณะผู้ร่วมเรียนรู้',
    'ที่อยู่',
    'ลักษณะที่อยู่อาศัย',
    'เบอร์โทร',
    'ระดับการศึกษา',
    'สถานภาพสมรส',
    'จำนวนสมาชิกครัวเรือน',
    'ภาระพึ่งพิงในครัวเรือน',
    'จำนวนบุตร',
    'อาชีพหลัก',
    'อาชีพเสริม',
    'รายได้ผู้ร่วมเรียนรู้/เดือน',
    'รายได้ผู้ร่วมเรียนรู้/ปี',
    'รายจ่ายผู้ร่วมเรียนรู้/เดือน',
    'รายจ่ายผู้ร่วมเรียนรู้/ปี',
    'หนี้สินผู้ร่วมเรียนรู้',
    'มีเงินออม',
    'จำนวนเงินออม',
    'รายได้ครัวเรือน/เดือน',
    'รายได้ครัวเรือน/ปี',
    'รายจ่ายครัวเรือน/เดือน',
    'รายจ่ายครัวเรือน/ปี',
    'หนี้สินรวมครัวเรือน',
    'ความเปราะบาง (สูงสุด 3 ข้อ)',
    'ระดับความพร้อม',
    'อาชีพที่สนใจ',
    'พี่เลี้ยง',
    'ภาคีหน่วยงาน',
    'ผู้สำรวจ',
    'Raw_JSON',
  ];

  const rows = records.map((r) => {
    const prefix = r.titlePrefix === 'อื่นๆ' ? r.customTitlePrefix : r.titlePrefix;
    const addr = [
      r.address.houseNo,
      r.address.moo ? `หมู่ ${r.address.moo}` : '',
      r.address.subDistrict ? `ต.${r.address.subDistrict}` : '',
      r.address.district ? `อ.${r.address.district}` : '',
      r.address.province ? `จ.${r.address.province}` : '',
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

    const { photoDataUrl: _omitPhoto, ...sheetSafeRecord } = r;

    return [
      r.id,
      r.updatedAt,
      r.operationalUnit,
      TARGET_GROUP_LABELS[r.targetGroup],
      prefix,
      r.fullName,
      r.hasNationalId ? r.nationalId : `${r.govCardType}: ${r.nationalId}`,
      r.gender,
      r.birthDateUnknown ? 'ไม่ทราบ/จำไม่ได้' : r.birthDate,
      r.age === '' ? '' : Number(r.age),
      charLabel,
      addr,
      housingLabel,
      r.phone,
      r.educationLevel,
      r.maritalStatus,
      r.householdMemberCount,
      dependentsLabel,
      r.hasChildren ? r.children.length : 0,
      r.hasMainOccupation ? r.mainOccupation : 'ไม่มี',
      r.hasSecondaryOccupation ? r.secondaryOccupation : 'ไม่มี',
      r.learnerMonthlyIncome,
      r.learnerMonthlyIncome * 12,
      r.learnerMonthlyExpense,
      r.learnerMonthlyExpense * 12,
      r.learnerDebt,
      r.learnerHasSavings ? 'มี' : 'ไม่มี',
      r.learnerSavingsAmount,
      r.householdMonthlyIncome,
      r.householdMonthlyIncome * 12,
      r.householdMonthlyExpense,
      r.householdMonthlyExpense * 12,
      r.householdDebt,
      r.vulnerabilities.join(', '),
      r.readinessLevel,
      `${r.interestedOccupationCategory}${r.interestedOccupationDetail ? `: ${r.interestedOccupationDetail}` : ''}`,
      r.mentorName,
      r.partnerAgency,
      r.surveyedBy,
      JSON.stringify({ ...sheetSafeRecord, syncStatus: 'synced' }),
    ];
  });

  return [header, ...rows];
}

function buildOnePlanRows(records: SurveyRecord[]): (string | number)[][] {
  const header = [
    'รหัสอ้างอิง',
    'ชื่อ-สกุล',
    'อายุ (ปี)',
    'พื้นที่ดำเนินงาน',
    'เบอร์โทร',
    'สมาชิกครอบครัว (คน)',
    'ความพร้อม',
    'ความเปราะบาง (3 ข้อ)',
    'บริบทความเปราะบาง',
    'ประเด็นที่',
    'ชื่อประเด็น 7 ด้าน',
    'สถานการณ์ปัจจุบัน',
    'ความต้องการ / สิ่งที่ต้องพัฒนา',
    'ภาคีที่ร่วมแก้ปัญหา',
  ];

  const rows: (string | number)[][] = [];
  records.forEach((r) => {
    ONE_PLAN_ASPECT_META.forEach((aspect) => {
      const item = r.onePlan[aspect.key];
      rows.push([
        r.id,
        r.fullName,
        r.age === '' ? '' : Number(r.age),
        r.operationalUnit,
        r.phone,
        r.householdMemberCount,
        r.readinessLevel,
        r.vulnerabilities.join(', '),
        r.vulnerabilityNarrative,
        aspect.number,
        aspect.label,
        item.currentSituation,
        item.developmentNeed,
        (item.partners || []).join(', '),
      ]);
    });
  });

  return [header, ...rows];
}

function buildChildrenRows(records: SurveyRecord[]): (string | number)[][] {
  const header = [
    'รหัสผู้ร่วมเรียนรู้',
    'ผู้ปกครอง/ผู้ร่วมเรียนรู้',
    'พื้นที่ดำเนินงาน',
    'บุตรคนที่',
    'เพศ',
    'อายุ (ปี)',
    'ช่วงวัย',
    'สถานะการศึกษา',
    'ระดับชั้น/รายละเอียด',
    'สถานการณ์รายบุคคล',
    'สิ่งที่ต้องการช่วยเหลือ',
  ];

  const rows: (string | number)[][] = [];
  records.forEach((r) => {
    r.children.forEach((child, idx) => {
      rows.push([
        r.id,
        r.fullName,
        r.operationalUnit,
        idx + 1,
        child.gender,
        child.age === '' ? '' : Number(child.age),
        child.ageGroup,
        child.educationStatus,
        child.educationLevelDetail,
        child.situation,
        child.needsSupport,
      ]);
    });
  });

  return [header, ...rows];
}

function formatSheetCareerList(
  items: ReturnType<typeof normalizeCareerPlan>['desiredOccupations'],
  groupByCategory = false
): string {
  if (items.length === 0) return '-';
  if (!groupByCategory) {
    return items
      .map((x) => {
        const detail = x.detail.trim();
        return detail ? `• ${x.item} (${detail})` : `• ${x.item}`;
      })
      .join('\n');
  }
  const grouped = new Map<string, string[]>();
  items.forEach((x) => {
    const cleanCat = x.category.replace(/^\d+\.\s*/, '').trim() || 'อื่นๆ';
    const detail = x.detail.trim();
    const label = detail ? `${x.item} (${detail})` : x.item;
    const arr = grouped.get(cleanCat) || [];
    arr.push(label);
    grouped.set(cleanCat, arr);
  });
  return Array.from(grouped.entries())
    .map(([cat, labels]) => `• ${cat}: ${labels.join(', ')}`)
    .join('\n');
}

function buildCareerPlanRows(records: SurveyRecord[]): (string | number)[][] {
  const header = [
    'รหัสผู้ร่วมเรียนรู้',
    'อัปเดตล่าสุด',
    'ชื่อ-สกุล',
    'อายุ (ปี)',
    'พื้นที่ดำเนินงาน',
    'เบอร์โทร',
    'ระดับความพร้อม',
    'อาชีพหลักปัจจุบัน',
    'รายได้ผู้ร่วมเรียนรู้ (บ./ด.)',
    'พี่เลี้ยง',
    'สถานะจัดทำแผนอาชีพ',
    'ส่วนที่ 1: อาชีพสำหรับการพัฒนาและสร้างรายได้',
    'ส่วนที่ 2: ทุนหรือทรัพยากรที่มีอยู่เดิม',
    'ส่วนที่ 3: ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้',
    'สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจรายบุคคล-รายครัวเรือน',
  ];

  const rows = records.map((r) => {
    const prefix = r.titlePrefix === 'อื่นๆ' ? r.customTitlePrefix : r.titlePrefix;
    const cp = normalizeCareerPlan(r.careerPlan);
    const hasCareerPlan =
      cp.desiredOccupations.length > 0 ||
      cp.existingCapitals.length > 0 ||
      cp.developmentNeeds.length > 0 ||
      cp.businessGoalSummary.trim() !== '';
    const summaryText =
      cp.businessGoalSummary.trim() || generateCareerPlanSummary(cp) || '-';

    return [
      r.id,
      r.updatedAt,
      `${prefix} ${r.fullName || ''}`.trim(),
      r.age === '' ? '' : Number(r.age),
      r.operationalUnit,
      r.phone,
      r.readinessLevel,
      r.hasMainOccupation
        ? r.mainOccupation || r.mainOccupationCategory
        : 'ไม่มี',
      r.learnerMonthlyIncome,
      r.mentorName,
      hasCareerPlan ? 'จัดทำแผนแล้ว' : 'ยังไม่จัดทำแผน',
      formatSheetCareerList(cp.desiredOccupations),
      formatSheetCareerList(cp.existingCapitals),
      formatSheetCareerList(cp.developmentNeeds, true),
      summaryText,
    ];
  });

  return [header, ...rows];
}

async function writeAllTabsBatched(
  spreadsheetId: string,
  records: SurveyRecord[]
) {
  const encodedId = encodeURIComponent(spreadsheetId);
  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values:batchClear`,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: [
          `'${SHEET_TAB_SURVEYS}'!A1:AZ`,
          `'${SHEET_TAB_ONEPLAN}'!A1:AZ`,
          `'${SHEET_TAB_CHILDREN}'!A1:AZ`,
          `'${SHEET_TAB_CAREERPLAN}'!A1:AZ`,
        ],
      }),
    }
  );

  await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'${SHEET_TAB_SURVEYS}'!A1`,
            majorDimension: 'ROWS',
            values: buildSurveyRows(records),
          },
          {
            range: `'${SHEET_TAB_ONEPLAN}'!A1`,
            majorDimension: 'ROWS',
            values: buildOnePlanRows(records),
          },
          {
            range: `'${SHEET_TAB_CHILDREN}'!A1`,
            majorDimension: 'ROWS',
            values: buildChildrenRows(records),
          },
          {
            range: `'${SHEET_TAB_CAREERPLAN}'!A1`,
            majorDimension: 'ROWS',
            values: buildCareerPlanRows(records),
          },
        ],
      }),
    }
  );
}

/**
 * ซิงค์แบบสองทางกับ Google Sheets (รวมข้อมูลจาก Sheet และเครื่อง โดยยึดเวลา updatedAt ล่าสุด)
 */
export async function syncSurveysWithGoogleSheet(
  spreadsheetId: string,
  localRecords: SurveyRecord[]
): Promise<SurveyRecord[]> {
  // 1. ตรวจสอบและสร้างแท็บที่จำเป็นหากยังไม่มี
  await verifyAndEnsureSpreadsheetTabs(spreadsheetId);

  // 2. อ่านข้อมูลเดิมจาก Google Sheet (คอลัมน์ Raw_JSON)
  const encodedTab = encodeURIComponent(`'${SHEET_TAB_SURVEYS}'`);
  const existingData = await sheetsFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedTab}!A1:AZ`
  );

  const remoteRows: string[][] = existingData.values || [];
  const remoteMap = new Map<string, SurveyRecord>();

  if (remoteRows.length > 1) {
    const header = remoteRows[0];
    const jsonColIdx = header.indexOf('Raw_JSON');
    for (let i = 1; i < remoteRows.length; i++) {
      const row = remoteRows[i];
      if (jsonColIdx >= 0 && row[jsonColIdx]) {
        try {
          const parsed = JSON.parse(row[jsonColIdx]) as SurveyRecord;
          if (parsed && parsed.id) {
            remoteMap.set(parsed.id, parsed);
          }
        } catch {
          // ignore malformed json row
        }
      }
    }
  }

  // 3. ผสานข้อมูล (Merge Local & Remote)
  const mergedMap = new Map<string, SurveyRecord>(remoteMap);
  const nowIso = new Date().toISOString();

  localRecords.forEach((localRec) => {
    const remoteRec = mergedMap.get(localRec.id);
    if (localRec.deleted) {
      // ลบออกจากฐานข้อมูล Sheet ด้วย
      mergedMap.delete(localRec.id);
      return;
    }
    if (!remoteRec) {
      mergedMap.set(localRec.id, {
        ...localRec,
        syncStatus: 'synced',
        lastSyncedAt: nowIso,
        syncError: undefined,
      });
    } else {
      const localTime = new Date(localRec.updatedAt).getTime();
      const remoteTime = new Date(remoteRec.updatedAt).getTime();
      const winner = localTime >= remoteTime ? localRec : remoteRec;
      mergedMap.set(localRec.id, {
        ...winner,
        photoDataUrl: winner.photoDataUrl || localRec.photoDataUrl || '',
        syncStatus: 'synced',
        lastSyncedAt: nowIso,
        syncError: undefined,
      });
    }
  });

  const finalActiveRecords = Array.from(mergedMap.values()).filter(
    (r) => !r.deleted
  );

  // 4. เขียนข้อมูลล่าสุดลง Google Sheets ทั้ง 3 แท็บแบบ Batch (เร็วกว่าเดิม 3 เท่า)
  await writeAllTabsBatched(spreadsheetId, finalActiveRecords);

  return finalActiveRecords;
}

import React from 'react';
import { AlertTriangle, CheckCircle2, Edit3 } from 'lucide-react';
import { SurveyRecord } from '../types/survey';
import { SurveyAnomaly } from '../utils/anomalies';

interface AnomalyPanelProps {
  anomalies: SurveyAnomaly[];
  records: SurveyRecord[];
  onEditRecord: (record: SurveyRecord) => void;
}

export const AnomalyPanel: React.FC<AnomalyPanelProps> = ({
  anomalies,
  records,
  onEditRecord,
}) => {
  const errorCount = anomalies.filter((a) => a.severity === 'error').length;
  const warningCount = anomalies.filter((a) => a.severity === 'warning').length;

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              ศูนย์แจ้งเตือนความผิดปกติของข้อมูลแบบสำรวจ
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              ตรวจสอบความถูกต้องอัตโนมัติ: เลขบัตร 13 หลัก, ข้อมูลซ้ำ, รายได้-รายจ่ายขัดแย้ง, เงินออม, บุตร, ความเปราะบาง และ One Plan 7 ด้าน
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold tabular-nums">
            <span className="text-red-700">ข้อผิดพลาดสำคัญ: {errorCount} รายการ</span>
            <span className="text-amber-700">คำเตือน: {warningCount} รายการ</span>
          </div>
        </div>
      </div>

      {anomalies.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            ไม่พบความผิดปกติของข้อมูล
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            ข้อมูลผู้ร่วมเรียนรู้และ One Plan 7 ด้านทั้งหมดในระบบผ่านเกณฑ์การตรวจสอบเบื้องต้นแล้ว
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
              <tr>
                <th className="px-4 py-3">ระดับ</th>
                <th className="px-4 py-3">ผู้ร่วมเรียนรู้ / พื้นที่</th>
                <th className="px-4 py-3">หัวข้อที่พบปัญหา</th>
                <th className="px-4 py-3">รายละเอียดความผิดปกติ</th>
                <th className="px-4 py-3 text-right">แก้ไข</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {anomalies.map((item) => {
                const rec = records.find((r) => r.id === item.recordId);
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                      {item.severity === 'error' ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          ผิดพลาด
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          คำเตือน
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {item.fullName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {item.operationalUnit}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">
                      {item.field}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">
                      {item.message}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {rec && (
                        <button
                          type="button"
                          onClick={() => onEditRecord(rec)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0D5C63] hover:bg-teal-50 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          ไปแก้ไข
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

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
      <div className="rounded-xl border border-amber-200/80 bg-gradient-to-r from-[#FFF5E8] via-[#FFF9EE] to-[#FFF0F3] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              ศูนย์แจ้งเตือนความผิดปกติและข้อมูลที่ยังไม่สมบูรณ์
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              ตรวจสอบความถูกต้องอัตโนมัติ: เลขบัตร 13 หลัก, ข้อมูลซ้ำ, รายได้-รายจ่ายขัดแย้ง, เงินออม, บุตร, ความเปราะบาง และ One Plan 7 ด้าน
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
            <span className="rounded-lg border border-rose-200 bg-[#FFE9EE] px-3 py-1.5 text-rose-900">
              ข้อผิดพลาดสำคัญ: {errorCount} รายการ
            </span>
            <span className="rounded-lg border border-amber-200 bg-[#FFF2D6] px-3 py-1.5 text-amber-950">
              คำเตือน / ยังไม่สมบูรณ์: {warningCount} รายการ
            </span>
          </div>
        </div>
      </div>

      {anomalies.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-[#EAF9F1] p-10 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
          <h2 className="mt-3 text-base font-bold text-emerald-950">
            ไม่พบความผิดปกติของข้อมูล
          </h2>
          <p className="mt-1 text-xs text-emerald-900/80">
            ข้อมูลผู้ร่วมเรียนรู้และ One Plan 7 ด้านทั้งหมดในระบบผ่านเกณฑ์การตรวจสอบเบื้องต้นแล้ว
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-amber-200 bg-[#FFF2DC] text-xs font-bold text-amber-950">
              <tr>
                <th className="px-4 py-3">ระดับ</th>
                <th className="px-4 py-3">ผู้ร่วมเรียนรู้ / พื้นที่</th>
                <th className="px-4 py-3">หัวข้อที่พบปัญหา</th>
                <th className="px-4 py-3">รายละเอียดความผิดปกติ</th>
                <th className="px-4 py-3 text-right">แก้ไข</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-100">
              {anomalies.map((item) => {
                const rec = records.find((r) => r.id === item.recordId);
                const isError = item.severity === 'error';
                return (
                  <tr
                    key={item.id}
                    className={
                      isError
                        ? 'bg-[#FFF4F6] hover:bg-[#FFE9ED]'
                        : 'bg-[#FFFBF2] hover:bg-[#FFF3DC]'
                    }
                  >
                    <td className="px-4 py-3 text-xs font-semibold whitespace-nowrap">
                      {isError ? (
                        <span className="inline-flex items-center gap-1 rounded border border-rose-200 bg-[#FFE4EA] px-2 py-0.5 text-rose-900">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-700" />
                          ผิดพลาด
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-200 bg-[#FFF0CC] px-2 py-0.5 text-amber-950">
                          <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                          คำเตือน
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="inline-block rounded-md border border-amber-300 border-l-4 border-l-amber-500 bg-[#FFF3D6] px-2.5 py-0.5 font-bold text-slate-950">
                        {item.fullName}
                      </div>
                      <div className="mt-1 text-xs text-slate-600">
                        {item.operationalUnit}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-800">
                      {item.field}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-800">
                      {item.message}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {rec && (
                        <button
                          type="button"
                          onClick={() => onEditRecord(rec)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-[#E6FAF5] px-3 py-1.5 text-xs font-semibold text-teal-950 hover:bg-[#CFF2E9] whitespace-nowrap cursor-pointer"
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

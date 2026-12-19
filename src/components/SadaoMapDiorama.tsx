import React, { useState } from 'react';
import { ArrowUpRight, MapPin } from 'lucide-react';
import { OperationalUnit } from '../types/survey';

export interface UnitMapStat {
  unit: OperationalUnit;
  count: number;
  pct: number;
  generalCount: number;
  eefCount: number;
  readyCount: number;
  upgradeCount: number;
  notReadyCount: number;
}

interface SadaoMapDioramaProps {
  unitStats: UnitMapStat[];
  selectedUnit: OperationalUnit | 'ทั้งหมด';
  onDrillToUnit: (unit: OperationalUnit) => void;
  compact?: boolean;
}

const UNIT_MAP_CONFIG: Record<
  OperationalUnit,
  {
    left: string;
    top: string;
    accentHex: string;
    ringClass: string;
    badgeBg: string;
    badgeText: string;
    arrowDirection: 'up' | 'down';
  }
> = {
  'อบต.สำนักแต้ว': {
    left: '30%',
    top: '36%',
    accentHex: '#25793A',
    ringClass: 'border-[#25793A]/70 hover:border-[#25793A]',
    badgeBg: 'bg-[#E5F4E8]',
    badgeText: 'text-[#185629]',
    arrowDirection: 'up',
  },
  'อบต.ปริก': {
    left: '68%',
    top: '39.5%',
    accentHex: '#D97706',
    ringClass: 'border-[#D97706]/70 hover:border-[#B45309]',
    badgeBg: 'bg-[#FEF3C7]',
    badgeText: 'text-[#92400E]',
    arrowDirection: 'up',
  },
  'ทม.สะเดา': {
    left: '35%',
    top: '60%',
    accentHex: '#C82370',
    ringClass: 'border-[#C82370]/70 hover:border-[#9D174D]',
    badgeBg: 'bg-[#FCE7F3]',
    badgeText: 'text-[#831843]',
    arrowDirection: 'up',
  },
  'ทม.ปาดังเบซาร์': {
    left: '73%',
    top: '62.5%',
    accentHex: '#2563EB',
    ringClass: 'border-[#2563EB]/70 hover:border-[#1D4ED8]',
    badgeBg: 'bg-[#DBEAFE]',
    badgeText: 'text-[#1E3A8A]',
    arrowDirection: 'up',
  },
};

export const SadaoMapDiorama: React.FC<SadaoMapDioramaProps> = ({
  unitStats,
  selectedUnit,
  onDrillToUnit,
  compact = false,
}) => {
  const [hoveredUnit, setHoveredUnit] = useState<OperationalUnit | null>(null);
  const [imgError, setImgError] = useState(false);

  const activeInspectUnit =
    hoveredUnit || (selectedUnit !== 'ทั้งหมด' ? selectedUnit : null);
  const activeInspectStat = activeInspectUnit
    ? unitStats.find((s) => s.unit === activeInspectUnit) || null
    : null;

  return (
    <div className="flex flex-col">
      {/* Simulated 3D Map Diorama with Exact Aspect Ratio */}
      <div className="relative flex w-full items-center justify-center overflow-hidden rounded-xl border border-[#D4E2D6] bg-[#F8FAF6] px-1 py-1">
        <div
          className="relative mx-auto w-full"
          style={{
            aspectRatio: '1434 / 1097',
            maxWidth: compact ? '355px' : '520px',
          }}
        >
          {!imgError ? (
            <img
              src="/assets/aistudio/Sadao_District_3D_Map_Diorama_c941d4f1.png"
              alt="แผนที่จำลอง 3 มิติ พื้นที่ดำเนินงาน 4 แห่ง อำเภอสะเดา จังหวัดสงขลา"
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setImgError(true)}
              className="block h-full w-full object-fill select-none"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-[#EDF5EE] p-4 text-center text-xs text-[#1B6B4F]">
              <MapPin className="mb-1 h-6 w-6" />
              <span className="font-bold">แผนที่พื้นที่ดำเนินงาน อำเภอสะเดา จังหวัดสงขลา</span>
            </div>
          )}

          {/* 4 Floating Interactive Popup Callout Cards */}
          {unitStats.map((stat) => {
            const cfg = UNIT_MAP_CONFIG[stat.unit];
            const isSelected = selectedUnit === stat.unit;
            const isDimmed =
              selectedUnit !== 'ทั้งหมด' && !isSelected && hoveredUnit !== stat.unit;

            return (
              <button
                key={stat.unit}
                type="button"
                onClick={() => onDrillToUnit(stat.unit)}
                onMouseEnter={() => setHoveredUnit(stat.unit)}
                onMouseLeave={() => setHoveredUnit(null)}
                onFocus={() => setHoveredUnit(stat.unit)}
                onBlur={() => setHoveredUnit(null)}
                style={{ left: cfg.left, top: cfg.top }}
                title={`${stat.unit}: ${stat.count} คน (${stat.pct}%) · ด้อยโอกาส ${stat.generalCount} · ทุน กสศ. ${stat.eefCount} — คลิกเพื่อดูรายชื่อ`}
                className={`group absolute -translate-x-1/2 z-10 cursor-pointer rounded-lg border bg-white/95 px-1.5 py-1 text-left shadow-md transition-transform duration-150 hover:z-30 hover:scale-105 ${
                  cfg.ringClass
                } ${
                  isSelected
                    ? 'z-20 scale-[1.03] ring-2 ring-[#1B6B4F] ring-offset-1 shadow-lg'
                    : ''
                } ${isDimmed ? 'opacity-75 hover:opacity-100' : 'opacity-100'}`}
              >
                {/* Pointer Arrow pointing up toward area label on diorama */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-1.5 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-l border-t bg-white"
                  style={{ borderColor: cfg.accentHex }}
                />

                <div className="relative flex items-center justify-between gap-1 whitespace-nowrap">
                  <span className="flex items-center gap-1 text-[9.5px] font-bold text-slate-900">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cfg.accentHex }}
                    />
                    {stat.unit}
                  </span>
                  <span
                    className={`rounded px-1 font-mono text-[10.5px] font-extrabold tabular-nums ${cfg.badgeBg} ${cfg.badgeText}`}
                  >
                    {stat.count}
                  </span>
                </div>

                <div className="mt-0.5 flex items-center justify-between gap-1 whitespace-nowrap font-mono text-[8.5px] font-semibold text-slate-600 tabular-nums">
                  <span>ทั่วไป {stat.generalCount}</span>
                  <span className="text-slate-300">·</span>
                  <span className="text-[#9A5B13]">ทุน กสศ. {stat.eefCount}</span>
                  <span className="text-[#185A40]">({stat.pct}%)</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Interactive Inspection Bar */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E3ECE4] bg-[#F5F9F5] px-2.5 py-1.5 text-[11px]">
        {activeInspectStat ? (
          <>
            <div className="flex flex-wrap items-center gap-2 font-medium text-slate-800 tabular-nums">
              <span className="font-bold text-[#14533B]">
                {activeInspectStat.unit}: {activeInspectStat.count} คน
              </span>
              <span className="text-slate-400">·</span>
              <span>พร้อม {activeInspectStat.readyCount}</span>
              <span>ยกระดับ {activeInspectStat.upgradeCount}</span>
              <span>ไม่พร้อม {activeInspectStat.notReadyCount}</span>
            </div>
            <button
              type="button"
              onClick={() => onDrillToUnit(activeInspectStat.unit)}
              className="inline-flex items-center gap-0.5 font-bold text-[#1B6B4F] hover:underline whitespace-nowrap cursor-pointer"
            >
              ดูรายชื่อ
              <ArrowUpRight className="h-3 w-3" />
            </button>
          </>
        ) : (
          <div className="flex w-full items-center justify-between gap-2 text-slate-600">
            <span>ชี้หรือคลิกป๊อบอัพทั้ง 4 พื้นที่เพื่อดูรายละเอียดและเปิดรายชื่อ</span>
            <span className="font-mono font-bold text-[#185A40] tabular-nums whitespace-nowrap">
              อ.สะเดา จ.สงขลา
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

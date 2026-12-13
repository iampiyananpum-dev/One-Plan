import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  CAREER_CAPITAL_GROUPS,
  CAREER_DEVELOPMENT_NEED_GROUPS,
  CAREER_OCCUPATION_GROUPS,
  CareerPlanCatalogGroup,
  CareerPlanData,
  CareerPlanItemSelection,
  makeCareerSelectionId,
  normalizeCareerPlan,
} from '../types/survey';

type PartFilter = 'all' | 'part1' | 'part2' | 'part3';
type CareerPlanListKey =
  | 'desiredOccupations'
  | 'existingCapitals'
  | 'developmentNeeds';

interface CareerPlanEditorProps {
  value?: CareerPlanData | null;
  onChange: (next: CareerPlanData) => void;
  compact?: boolean;
}

export const CareerPlanEditor: React.FC<CareerPlanEditorProps> = ({
  value,
  onChange,
  compact = false,
}) => {
  const plan = useMemo(() => normalizeCareerPlan(value), [value]);
  const [activePart, setActivePart] = useState<PartFilter>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  };

  const toggleSelection = (
    listKey: CareerPlanListKey,
    category: string,
    itemLabel: string
  ) => {
    const id = makeCareerSelectionId(category, itemLabel);
    const currentList = plan[listKey];
    const exists = currentList.some((x) => x.id === id);
    const nextList: CareerPlanItemSelection[] = exists
      ? currentList.filter((x) => x.id !== id)
      : [
          ...currentList,
          {
            id,
            category,
            item: itemLabel,
            detail: '',
          },
        ];

    onChange({
      ...plan,
      [listKey]: nextList,
    });
  };

  const updateDetail = (
    listKey: CareerPlanListKey,
    category: string,
    itemLabel: string,
    detail: string
  ) => {
    const id = makeCareerSelectionId(category, itemLabel);
    const nextList = plan[listKey].map((x) =>
      x.id === id ? { ...x, detail } : x
    );
    onChange({
      ...plan,
      [listKey]: nextList,
    });
  };

  const renderGroupSection = (
    partTitle: string,
    partSubtitle: string,
    partNumber: number,
    listKey: CareerPlanListKey,
    groups: CareerPlanCatalogGroup[],
    accentBorder: string,
    accentBg: string,
    accentText: string,
    icon: React.ReactNode
  ) => {
    const selectedList = plan[listKey];
    const selectedById = new Map<string, CareerPlanItemSelection>(
      selectedList.map((s) => [s.id, s])
    );

    return (
      <div className="space-y-4 rounded-xl border border-slate-300 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-start gap-2.5">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${accentBg} ${accentText}`}
            >
              {icon}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-950 sm:text-base">
                ส่วนที่ {partNumber}. {partTitle}
              </h3>
              <p className="text-xs text-slate-600">{partSubtitle}</p>
            </div>
          </div>

          <div className="text-xs font-bold text-slate-800 tabular-nums">
            เลือกแล้ว{' '}
            <span className="font-mono text-sm font-bold text-[#0D5C63]">
              {selectedList.length}
            </span>{' '}
            รายการ
          </div>
        </div>

        <div className="space-y-3">
          {groups.map((group) => {
            const isCollapsed = Boolean(collapsedGroups[group.id]);
            const groupSelectedCount = group.items.filter((it) =>
              selectedById.has(makeCareerSelectionId(group.title, it.label))
            ).length;

            return (
              <div
                key={group.id}
                className="overflow-hidden rounded-lg border border-slate-300 bg-[#F3F7FB]"
              >
                <button
                  type="button"
                  onClick={() => toggleGroupCollapse(group.id)}
                  className="flex w-full items-center justify-between gap-2 bg-[#E5EEF7] px-3.5 py-2.5 text-left hover:bg-[#D8E5F2] cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span className="text-xs font-bold text-slate-900 sm:text-sm">
                      {group.title}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      groupSelectedCount > 0 ? 'text-[#0D5C63]' : 'text-slate-400'
                    }`}
                  >
                    {groupSelectedCount > 0
                      ? `เลือก ${groupSelectedCount} ข้อ`
                      : `${group.items.length} ตัวเลือก`}
                  </span>
                </button>

                {!isCollapsed && (
                  <div className="grid grid-cols-1 gap-2.5 p-3 md:grid-cols-2">
                    {group.items.map((item) => {
                      const selId = makeCareerSelectionId(group.title, item.label);
                      const existing = selectedById.get(selId);
                      const checked = Boolean(existing);

                      return (
                        <div
                          key={selId}
                          className={`rounded-lg border p-2.5 transition-colors ${
                            checked
                              ? `${accentBorder} ${accentBg}`
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <label className="flex cursor-pointer items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleSelection(listKey, group.title, item.label)
                              }
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#0D5C63]"
                            />
                            <div className="min-w-0 flex-1">
                              <span
                                className={`block text-xs sm:text-[13px] ${
                                  checked
                                    ? 'font-semibold text-slate-900'
                                    : 'font-medium text-slate-700'
                                }`}
                              >
                                {item.label}
                              </span>
                              {item.hint && (
                                <span className="mt-0.5 block text-[11px] text-slate-500">
                                  ({item.hint})
                                </span>
                              )}
                            </div>
                          </label>

                          {checked && (
                            <div className="mt-2 pl-6">
                              <input
                                type="text"
                                value={existing?.detail || ''}
                                onChange={(e) =>
                                  updateDetail(
                                    listKey,
                                    group.title,
                                    item.label,
                                    e.target.value
                                  )
                                }
                                placeholder={
                                  item.detailPlaceholder ||
                                  'กรอกรายละเอียดเพิ่มเติม...'
                                }
                                maxLength={500}
                                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#0D5C63] focus:outline-none"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const totalSelected =
    plan.desiredOccupations.length +
    plan.existingCapitals.length +
    plan.developmentNeeds.length;

  return (
    <div className="space-y-4">
      {/* Top Part Selector & Quick Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-300 bg-[#E5EEF6] p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: `แสดงทั้ง 3 ส่วน (${totalSelected})` },
            {
              id: 'part1' as const,
              label: `1. อาชีพที่ต้องการ (${plan.desiredOccupations.length})`,
            },
            {
              id: 'part2' as const,
              label: `2. ทุน/ทรัพยากรเดิม (${plan.existingCapitals.length})`,
            },
            {
              id: 'part3' as const,
              label: `3. สิ่งที่ต้องการพัฒนา (${plan.developmentNeeds.length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActivePart(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activePart === tab.id
                  ? 'bg-[#0D5C63] text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600">
          <button
            type="button"
            onClick={() => setCollapsedGroups({})}
            className="underline hover:text-slate-900 cursor-pointer"
          >
            ขยายทุกหมวด
          </button>
          <span className="text-slate-300">|</span>
          <button
            type="button"
            onClick={() => {
              const allIds: Record<string, boolean> = {};
              [
                ...CAREER_OCCUPATION_GROUPS,
                ...CAREER_CAPITAL_GROUPS,
                ...CAREER_DEVELOPMENT_NEED_GROUPS,
              ].forEach((g) => {
                allIds[g.id] = true;
              });
              setCollapsedGroups(allIds);
            }}
            className="underline hover:text-slate-900 cursor-pointer"
          >
            ย่อทุกหมวด
          </button>
        </div>
      </div>

      {/* Selected Summary Strip (Compact overview when items chosen) */}
      {!compact && totalSelected > 0 && (
        <div className="rounded-xl border border-teal-300 bg-[#D2F2E8] p-4">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0D5C63]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>สรุปหัวข้อที่เลือกไว้แล้ว ({totalSelected} รายการ)</span>
          </div>
          <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            <div>
              <p className="font-bold text-slate-800">
                ส่วนที่ 1 อาชีพที่ต้องการ ({plan.desiredOccupations.length})
              </p>
              {plan.desiredOccupations.length === 0 ? (
                <p className="mt-1 text-slate-400">- ยังไม่เลือก -</p>
              ) : (
                <ul className="mt-1 space-y-1 text-slate-700">
                  {plan.desiredOccupations.map((x) => (
                    <li key={x.id}>
                      • <span className="font-medium">{x.item}</span>
                      {x.detail ? ` (${x.detail})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="font-bold text-slate-800">
                ส่วนที่ 2 ทุน/ทรัพยากรเดิม ({plan.existingCapitals.length})
              </p>
              {plan.existingCapitals.length === 0 ? (
                <p className="mt-1 text-slate-400">- ยังไม่เลือก -</p>
              ) : (
                <ul className="mt-1 space-y-1 text-slate-700">
                  {plan.existingCapitals.map((x) => (
                    <li key={x.id}>
                      • <span className="font-medium">{x.item}</span>
                      {x.detail ? ` (${x.detail})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <p className="font-bold text-slate-800">
                ส่วนที่ 3 สิ่งที่ต้องการพัฒนา ({plan.developmentNeeds.length})
              </p>
              {plan.developmentNeeds.length === 0 ? (
                <p className="mt-1 text-slate-400">- ยังไม่เลือก -</p>
              ) : (
                <ul className="mt-1 space-y-1 text-slate-700">
                  {plan.developmentNeeds.map((x) => (
                    <li key={x.id}>
                      • <span className="font-medium">{x.item}</span>
                      {x.detail ? ` (${x.detail})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Part 1 */}
      {(activePart === 'all' || activePart === 'part1') &&
        renderGroupSection(
          'อาชีพสำหรับการพัฒนาและสร้างรายได้',
          'เลือกกลุ่มอาชีพและระบุรายละเอียดเพิ่มเติม (เลือกได้มากกว่า 1 ข้อ)',
          1,
          'desiredOccupations',
          CAREER_OCCUPATION_GROUPS,
          'border-[#0D5C63]',
          'bg-[#D1F2E8]',
          'text-[#0D5C63]',
          <Briefcase className="h-4 w-4" />
        )}

      {/* Part 2 */}
      {(activePart === 'all' || activePart === 'part2') &&
        renderGroupSection(
          'ทุนหรือทรัพยากรที่มีอยู่เดิม',
          'ประเมินทุนและทรัพยากรตั้งต้นของบุคคลและครัวเรือน (เลือกได้มากกว่า 1 ข้อ)',
          2,
          'existingCapitals',
          CAREER_CAPITAL_GROUPS,
          'border-emerald-700',
          'bg-[#D2F2DC]',
          'text-emerald-800',
          <Layers className="h-4 w-4" />
        )}

      {/* Part 3 */}
      {(activePart === 'all' || activePart === 'part3') &&
        renderGroupSection(
          'ความต้องการพัฒนาอาชีพ ทักษะ และการสร้างรายได้',
          'ระบุสิ่งที่ต้องการรับการส่งเสริมและพัฒนา (เลือกได้มากกว่า 1 ข้อ)',
          3,
          'developmentNeeds',
          CAREER_DEVELOPMENT_NEED_GROUPS,
          'border-sky-700',
          'bg-[#D2E8FD]',
          'text-sky-800',
          <Sparkles className="h-4 w-4" />
        )}

      {/* Business / Career Plan Summary Note */}
      <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-xs">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 sm:text-sm">
          <Target className="h-4 w-4 text-[#0D5C63]" />
          สรุปแนวทางแผนอาชีพ / แผนพัฒนาธุรกิจรายบุคคล-รายครัวเรือน (ถ้ามี)
        </label>
        <textarea
          rows={3}
          value={plan.businessGoalSummary}
          onChange={(e) =>
            onChange({
              ...plan,
              businessGoalSummary: e.target.value,
            })
          }
          maxLength={2000}
          placeholder="เช่น เป้าหมายรายได้ต่อเดือน แผนต่อยอดจากทุนเดิมที่มี ลำดับความเร่งด่วนในการฝึกอบรม/จัดหาเครื่องมือ หรือแนวทางเชื่อมโยงตลาด..."
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm focus:border-[#0D5C63] focus:outline-none"
        />
      </div>
    </div>
  );
};

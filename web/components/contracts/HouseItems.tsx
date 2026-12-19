"use client";

import { Home, Plus, Trash2, X } from "lucide-react";
import { btn, card } from "@/components/ui/controls";
import { OTHER, emptyHouse, houseActive, houseKey, houseTypes, isHouseType, type ActiveHouseItem, type HouseState } from "@/lib/contracts/house";
import { newId, type SpecData } from "@/lib/contracts/spec";
import { Choice, Labeled, TextArea, TextInput } from "./bits";
import { StepIntro, type Update } from "./MoneyClauses";

/** عقد بناء منزل سكني — اختيار النوع (هيكل · تشطيبات · تسليم مفتاح) */
export function HouseTypePicker({ data, update }: { data: SpecData; update: Update }) {
  return (
    <section>
      <StepIntro title="نوع عقد المنزل" text="اختر ما يشمله العقد. يمكنك تغيير النوع لاحقاً، وتبقى إجاباتك محفوظة." />
      <div role="radiogroup" aria-label="نوع عقد المنزل" className="grid gap-3 sm:grid-cols-3">
        {houseTypes.map((t) => {
          const active = data.type === t.value;
          return (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => update((d) => void (d.type = t.value))}
              className={`flex flex-col items-start gap-2 rounded-lg border p-5 text-start transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 ${
                active ? "border-primary bg-primary text-white" : "border-line bg-white text-charcoal hover:border-gray/50"
              }`}
            >
              <span className="flex items-center gap-2 font-bold">
                <Home aria-hidden className="size-4" /> {t.label}
              </span>
              <span className={`text-sm leading-6 ${active ? "text-white/85" : "text-muted"}`}>{t.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** مواصفات البناء: الفقرات الأساسية، والثانوية المضافة، والفقرات الخاصة */
export function HouseItems({ data, update, show }: { data: SpecData; update: Update; show: (p: string) => boolean }) {
  const h = data.house ?? emptyHouse();
  const sections = houseActive(isHouseType(data.type) ? data.type : undefined, h);
  const edit = (fn: (h: HouseState) => void) => update((d) => fn((d.house ??= emptyHouse())));
  const setValue = (id: string, field: "c" | "t", v: string) => edit((x) => void (x.v[id] = { ...(x.v[id] ?? {}), [field]: v }));

  return (
    <section className="space-y-6">
      <StepIntro
        title="مواصفات البناء"
        text="الفقرات الأساسية مطلوبة: اختر النوع واكتب التفاصيل. الفقرات الثانوية اختيارية، أضفها إذا كانت ضمن الاتفاق. وتقدر تضيف أي فقرة خاصة في الأسفل."
      />
      {sections.map((s) => (
        <div key={s.key} id={`grp-${s.key}`} className={`${card} scroll-mt-36`}>
          <h3 className="border-b border-line px-5 py-3 text-base font-semibold text-heading">{s.label}</h3>
          <ul className="divide-y divide-line">
            {s.active.map((i) => (
              <li key={i.id} className="px-5 py-4">
                <ItemRow item={i} missing={show(`house.${i.id}`)} onChange={(f, v) => setValue(i.id, f, v)} onRemove={i.essential ? undefined : () => edit((x) => void delete x.on[i.id])} />
              </li>
            ))}
          </ul>
          {s.available.length > 0 && (
            <div className="border-t border-line bg-surface-2 px-5 py-4">
              <p className="text-xs font-semibold text-muted">فقرات ثانوية (اختيارية)</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {s.available.map((i) => (
                  <button
                    key={i.key}
                    type="button"
                    onClick={() => edit((x) => void (x.on[houseKey(s.key, i.key)] = true))}
                    className="rounded-sm border border-dashed border-gray/50 bg-white px-2.5 py-1 text-xs text-charcoal hover:border-primary"
                  >
                    + {i.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ))}

      <div id="grp-extras" className={`${card} scroll-mt-36 p-5`}>
        <h3 className="text-base font-semibold text-heading">فقرات أخرى</h3>
        <p className="mt-1 text-xs text-muted">أي بند اتفقتم عليه وغير موجود بالأعلى.</p>
        <div className="mt-4 space-y-4">
          {h.extras.map((e, n) => {
            const miss = show(`house.extras.${e.id}`);
            return (
              <div key={e.id} className="space-y-2 border-s-2 border-ies-gold/50 ps-4">
                <div className="flex gap-2">
                  <div className="flex-1">
                    <TextInput
                      value={e.title}
                      placeholder={`عنوان الفقرة ${n + 1}`}
                      missing={miss && !e.title?.trim()}
                      onChange={(v) => edit((x) => void (x.extras.find((y) => y.id === e.id)!.title = v))}
                    />
                  </div>
                  <button type="button" className={btn.ghost} aria-label="حذف الفقرة" onClick={() => edit((x) => void (x.extras = x.extras.filter((y) => y.id !== e.id)))}>
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <TextArea
                  value={e.text}
                  rows={2}
                  placeholder="المواصفة كما اتفقتم عليها"
                  missing={miss && !e.text?.trim()}
                  onChange={(v) => edit((x) => void (x.extras.find((y) => y.id === e.id)!.text = v))}
                />
              </div>
            );
          })}
        </div>
        <button type="button" className={`${btn.ghost} mt-2`} onClick={() => edit((x) => void x.extras.push({ id: newId() }))}>
          <Plus className="size-4" /> إضافة فقرة
        </button>
      </div>
    </section>
  );
}

function ItemRow({ item, missing, onChange, onRemove }: { item: ActiveHouseItem; missing: boolean; onChange: (f: "c" | "t", v: string) => void; onRemove?: () => void }) {
  const { c, t } = item.value;
  const needText = !item.options || c === OTHER || (item.key === "supply" && c === "مشترك");
  const textLabel = item.options ? (c === OTHER ? "اكتب النوع والتفاصيل" : item.text) : (item.text ?? "المواصفة");
  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold text-charcoal">
          {item.title}
          {!item.essential && <span className="ms-2 text-xs font-normal text-muted">(ثانوية)</span>}
          {missing && <span className="ms-2 text-xs font-medium text-danger">مطلوب</span>}
        </p>
        {onRemove && (
          <button type="button" className="text-muted hover:text-danger" aria-label={`إزالة ${item.title}`} onClick={onRemove}>
            <X className="size-4" />
          </button>
        )}
      </div>
      {item.options && (
        <Choice
          label={item.title}
          value={c}
          missing={missing && !c}
          options={[...item.options, OTHER].map((o) => ({ value: o, label: o }))}
          onChange={(v) => onChange("c", v)}
        />
      )}
      {textLabel && (
        <Labeled id={`h-${item.id}`} label={<span className="text-xs text-muted">{textLabel}</span>} optional={!needText}>
          <TextArea id={`h-${item.id}`} rows={1} value={t} placeholder={item.placeholder} missing={missing && needText && !t?.trim()} onChange={(v) => onChange("t", v)} />
        </Labeled>
      )}
    </div>
  );
}

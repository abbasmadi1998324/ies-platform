"use client";

import { Plus, Trash2 } from "lucide-react";
import { btn, card, inputClass } from "@/components/ui/controls";
import { fmtMoney, type ClauseField } from "@/lib/contracts/clauses";
import { clausesFor, newId, startLabels, toNumber, type SpecData } from "@/lib/contracts/spec";
import { amountInWords } from "@/lib/contracts/words";
import { Choice, Labeled, TextArea, TextInput, YesNo } from "./bits";

/** أقسام المبلغ والدفعات والمدة، والشروط العامة — منشئ العقود */

export type Update = (fn: (d: SpecData) => void) => void;

export function StepIntro({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-semibold text-heading">{title}</h2>
      {text && <p className="mt-1 max-w-3xl text-sm leading-7 text-muted">{text}</p>}
    </div>
  );
}

export function StepMoney({ data, update, show }: { data: SpecData; update: Update; show: (p: string) => boolean }) {
  const total = toNumber(data.money.total);
  const sum = data.money.payments.reduce((s, p) => s + (toNumber(p.amount) ?? 0), 0);
  return (
    <section className="space-y-6">
      <StepIntro title="مبلغ العقد والدفعات ومدة التنفيذ" text="المبالغ بالدينار العراقي. اكتبوا الأرقام فقط." />
      <div className={`${card} space-y-5 p-5`}>
        <Labeled label="طريقة تحديد مبلغ العقد" missing={show("money.method")}>
          <Choice
            label="طريقة تحديد المبلغ"
            value={data.money.method}
            missing={show("money.method")}
            onChange={(v) => update((d) => void (d.money.method = v))}
            options={[
              { value: "lump", label: "مبلغ مقطوع لكل الأعمال" },
              { value: "measured", label: "حسب الكميات المنفذة وأسعار الوحدة" },
            ]}
          />
        </Labeled>
        {data.money.method && (
          <Labeled
            id="m-total"
            label={data.money.method === "lump" ? "مبلغ العقد الإجمالي (دينار عراقي)" : "المبلغ التخميني للعقد (دينار عراقي)"}
            optional={data.money.method === "measured"}
            missing={show("money.total")}
            hint={total ? amountInWords(total) : data.money.method === "measured" ? "عند اختيار «حسب الكميات» يُرفق جدول الكميات وأسعار الوحدة كملحق للعقد." : undefined}
          >
            <TextInput id="m-total" value={data.money.total} onChange={(v) => update((d) => void (d.money.total = v))} inputMode="numeric" dir="ltr" missing={show("money.total")} />
          </Labeled>
        )}
      </div>

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-semibold text-charcoal">الدفعات</h3>
        <p className="mt-1 text-xs text-muted">متى تُدفع كل دفعة وكم مبلغها. مثلاً: دفعة عند توقيع العقد، دفعة بعد صب السقف…</p>
        {show("money.payments") && <p className="mt-2 text-xs font-medium text-danger">أضيفوا دفعة واحدة على الأقل.</p>}
        <div className="mt-4 space-y-3">
          {data.money.payments.map((p, i) => (
            <div key={p.id} className="grid items-start gap-3 sm:grid-cols-[2rem_1fr_12rem_auto]">
              <span className="pt-2.5 text-sm font-semibold text-muted">{i + 1}</span>
              <TextInput
                value={p.when}
                placeholder="موعد الاستحقاق"
                missing={show(`payments.${p.id}.when`)}
                onChange={(v) => update((d) => void (d.money.payments.find((x) => x.id === p.id)!.when = v))}
              />
              <TextInput
                value={p.amount}
                placeholder="المبلغ"
                inputMode="numeric"
                dir="ltr"
                missing={show(`payments.${p.id}.amount`)}
                onChange={(v) => update((d) => void (d.money.payments.find((x) => x.id === p.id)!.amount = v))}
              />
              <button type="button" className={btn.ghost} aria-label={`حذف الدفعة ${i + 1}`} onClick={() => update((d) => void (d.money.payments = d.money.payments.filter((x) => x.id !== p.id)))}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <button type="button" className={btn.ghost} onClick={() => update((d) => void d.money.payments.push({ id: newId() }))}>
            <Plus className="size-4" /> إضافة دفعة
          </button>
          {sum > 0 && (
            <span className={`text-xs ${data.money.method === "lump" && total && sum !== total ? "font-medium text-danger" : "text-muted"}`}>
              مجموع الدفعات: {fmtMoney(String(sum))} {total ? `من ${fmtMoney(String(total))}` : ""}
            </span>
          )}
        </div>
      </div>

      <div className={`${card} grid gap-4 p-5 sm:grid-cols-2`}>
        <Labeled id="d-days" label="مدة التنفيذ (يوم)" missing={show("duration.days")}>
          <TextInput id="d-days" value={data.duration.days} onChange={(v) => update((d) => void (d.duration.days = v))} inputMode="numeric" dir="ltr" missing={show("duration.days")} />
        </Labeled>
        <Labeled id="d-start" label="تبدأ المدة" missing={show("duration.start")}>
          <select
            id="d-start"
            value={data.duration.start ?? ""}
            onChange={(e) => update((d) => void (d.duration.start = (e.target.value || undefined) as SpecData["duration"]["start"]))}
            className={inputClass(show("duration.start"))}
          >
            <option value="">اختر</option>
            {Object.entries(startLabels).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </Labeled>
        {data.duration.start === "date" && (
          <Labeled id="d-date" label="تاريخ البدء" missing={show("duration.startDate")}>
            <TextInput id="d-date" type="date" value={data.duration.startDate} onChange={(v) => update((d) => void (d.duration.startDate = v))} missing={show("duration.startDate")} />
          </Labeled>
        )}
      </div>
    </section>
  );
}

/* ───────────── 6. الشروط ───────────── */

export function StepClauses({ data, update, show }: { data: SpecData; update: Update; show: (p: string) => boolean }) {
  const setField = (key: string, field: string, v: string) =>
    update((d) => {
      const entry = (d.clauses[key] ??= {});
      entry.fields = { ...(entry.fields ?? {}), [field]: v };
    });
  return (
    <section className="space-y-4">
      <StepIntro title="الشروط العامة" text="لكل شرط: هل تريدون تضمينه في العقد؟ إذا «نعم» املأوا ما اتفقتم عليه. لا توجد أرقام جاهزة — أنتم تحددونها." />
      {clausesFor(data).map((c) => {
        const entry = data.clauses[c.key];
        const on = c.always || entry?.has === true;
        return (
          <div key={c.key} className={`${card} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-charcoal">{c.title}</h3>
                <p className="mt-0.5 text-xs leading-6 text-muted">{c.question}</p>
              </div>
              {!c.always && (
                <YesNo
                  label={c.title}
                  value={entry?.has}
                  missing={show(`clauses.${c.key}.has`)}
                  yes="تضمين"
                  no="لا"
                  onChange={(v) => update((d) => void (d.clauses[c.key] = { ...(d.clauses[c.key] ?? {}), has: v }))}
                />
              )}
            </div>
            {on && c.fields.length > 0 && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {c.fields.map((f) => (
                  <ClauseFieldInput key={f.key} id={`${c.key}-${f.key}`} field={f} value={entry?.fields?.[f.key]} missing={show(`clauses.${c.key}.${f.key}`)} onChange={(v) => setField(c.key, f.key, v)} />
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className={`${card} p-5`}>
        <h3 className="text-sm font-semibold text-charcoal">شروط أخرى اتفقتم عليها</h3>
        <div className="mt-3 space-y-4">
          {data.customClauses.map((c, i) => (
            <div key={c.id} className="space-y-2 border-s-2 border-ies-gold/50 ps-4">
              <div className="flex gap-2">
                <div className="flex-1">
                  <TextInput
                    value={c.title}
                    placeholder={`عنوان الشرط ${i + 1}`}
                    missing={show(`customClauses.${c.id}`) && !c.title?.trim()}
                    onChange={(v) => update((d) => void (d.customClauses.find((x) => x.id === c.id)!.title = v))}
                  />
                </div>
                <button type="button" className={btn.ghost} aria-label="حذف الشرط" onClick={() => update((d) => void (d.customClauses = d.customClauses.filter((x) => x.id !== c.id)))}>
                  <Trash2 className="size-4" />
                </button>
              </div>
              <TextArea
                value={c.text}
                rows={3}
                placeholder="نص الشرط كما اتفقتم عليه"
                missing={show(`customClauses.${c.id}`) && !c.text?.trim()}
                onChange={(v) => update((d) => void (d.customClauses.find((x) => x.id === c.id)!.text = v))}
              />
            </div>
          ))}
        </div>
        <button type="button" className={`${btn.ghost} mt-2`} onClick={() => update((d) => void d.customClauses.push({ id: newId() }))}>
          <Plus className="size-4" /> إضافة شرط
        </button>
      </div>
    </section>
  );
}

function ClauseFieldInput({ id, field, value, missing, onChange }: { id: string; field: ClauseField; value: string | undefined; missing: boolean; onChange: (v: string) => void }) {
  if (field.kind === "party" || field.kind === "choice") {
    const options = field.kind === "party" ? [{ value: "first", label: "الطرف الأول" }, { value: "second", label: "الطرف الثاني" }] : (field.options ?? []);
    return (
      <div className="sm:col-span-2">
        <Labeled label={field.label} missing={missing}>
          <Choice label={field.label} value={value} options={options} missing={missing} onChange={onChange} />
        </Labeled>
      </div>
    );
  }
  return (
    <Labeled id={id} label={field.label} missing={missing} hint={field.unit && field.kind === "number" ? `بالـ${field.unit}` : undefined}>
      <TextInput id={id} value={value} onChange={onChange} missing={missing} placeholder={field.hint} inputMode={field.kind === "number" ? "numeric" : undefined} dir={field.kind === "number" ? "ltr" : undefined} />
    </Labeled>
  );
}


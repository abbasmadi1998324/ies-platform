import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { options, type SpaceType } from "./input";

/**
 * الاستخراج الآلي لجدول الفضاءات من المخطط المعماري (PDF أو صورة) بنموذج Claude.
 *
 * - يُرسل ملف المخطط وأسماء الطوابق فقط — لا اسم المشروع ولا اسم المالك ولا هاتفه ولا اسم الملف.
 * - النتيجة اقتراح يراجعه المستخدم ويعدّله قبل الحساب، ويراجعه فريق المنصة لاحقاً. الدقة غير مضمونة.
 * - كل طلب له كلفة على حساب Anthropic الخاص بالمنصة؛ عدد المحاولات محدود لكل مخطط.
 * - يتطلب ANTHROPIC_API_KEY في متغيرات البيئة (أو TAKEOFF_AI=off لإيقافه).
 */

export const AI_MODEL = "claude-opus-5-5";

export function aiConfigured(): boolean {
  const flag = process.env.TAKEOFF_AI;
  if (flag === "off") return false;
  return flag === "on" || !!process.env.ANTHROPIC_API_KEY || !!process.env.ANTHROPIC_AUTH_TOKEN;
}

const spaceKeys = options.spaceType.map(([k]) => k) as [SpaceType, ...SpaceType[]];

const Extraction = z.object({
  plan_readable: z.boolean(),
  scale_note: z.string(),
  spaces: z.array(
    z.object({
      floor_index: z.number().int(),
      type: z.enum(spaceKeys),
      name: z.string(),
      length_m: z.number(),
      width_m: z.number(),
      count: z.number().int(),
      dims_source: z.enum(["annotated", "scaled", "estimated"]),
    }),
  ),
  warnings: z.array(z.string()),
});
export type ExtractionResult = z.infer<typeof Extraction>;

const SYSTEM = `You read architectural floor plans of residential houses (mostly Iraqi villas) and produce a table of spaces for a quantity takeoff.

For every enclosed or clearly bounded space drawn on the plan(s):
- type: classify by function using exactly one of: ${options.spaceType.map(([k, l]) => `${k} (${l})`).join(", ")}. A guest WC or a small toilet is "bathroom". A hall or family sitting area is "living". A dining room is "living" unless it is clearly part of reception. Laundry and maid rooms are "storage". Gardens, terraces, balconies and open yards inside the plot are "outdoor".
- name: the room label as written on the plan, in Arabic if the plan is Arabic (translate English labels to Arabic). Empty string if unlabeled.
- length_m and width_m: internal clear dimensions in metres, length >= width. Prefer dimensions written on the drawing (convert cm or mm to m). If none are written, derive them from the scale bar, the overall dimension chains, or standard elements (internal doors are about 0.9 m wide). For irregular shapes give the rectangle with the same floor area.
- dims_source: "annotated" if read from written dimensions, "scaled" if measured with a scale or dimension chain, "estimated" if guessed from proportions.
- floor_index: the index of the floor in the list the user gives, matched by the plan's title (e.g. "الطابق الأرضي" / "Ground floor" is usually index 0). If the document contains one plan and the list has one floor, use 0.
- count: 1. Use a larger count only when the plan explicitly repeats identical units.

Rules:
- Do not invent spaces that are not drawn. Do not include wall thicknesses, shafts or ducts.
- If the drawing is not a floor plan or is unreadable, set plan_readable to false, return an empty spaces list, and explain why in warnings.
- scale_note: one short Arabic sentence about how the dimensions were obtained (scale found, written dimensions, or estimated).
- warnings: short Arabic sentences about anything the reviewer must check (illegible dimensions, plans for floors not in the list, missing floors, uncertain classifications). Keep the list short.`;

export type ExtractOk = { ok: true; data: ExtractionResult; model: string };
export type ExtractErr = { ok: false; error: string; notConfigured?: boolean };

export async function extractSpacesFromPlan(file: { bytes: Uint8Array; mime: string }, floors: string[]): Promise<ExtractOk | ExtractErr> {
  const data = Buffer.from(file.bytes).toString("base64");
  const source =
    file.mime === "application/pdf"
      ? ({ type: "document", source: { type: "base64", media_type: "application/pdf", data } } as const)
      : ({ type: "image", source: { type: "base64", media_type: file.mime as "image/png" | "image/jpeg" | "image/webp", data } } as const);
  const floorList = floors.map((f, i) => `${i}: ${f}`).join("\n");

  try {
    const client = new Anthropic({ timeout: 240_000, maxRetries: 1 });
    const res = await client.beta.messages.parse({
      model: AI_MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM,
      output_config: { effort: "high", format: betaZodOutputFormat(Extraction) },
      messages: [
        {
          role: "user",
          content: [source, { type: "text", text: `Floors of this house (index: name):\n${floorList}\n\nExtract the table of spaces.` }],
        },
      ],
    });
    if (res.stop_reason === "refusal") return { ok: false, error: "تعذر على خدمة الذكاء الاصطناعي قراءة هذا الملف. أدخل الفضاءات يدوياً." };
    if (res.stop_reason === "max_tokens") return { ok: false, error: "المخطط كبير جداً لقراءته دفعة واحدة. ارفع صفحات المساقط فقط أو أدخل الفضاءات يدوياً." };
    if (!res.parsed_output) return { ok: false, error: "لم تُرجع الخدمة جدولاً صالحاً. حاول مجدداً أو أدخل الفضاءات يدوياً." };
    return { ok: true, data: res.parsed_output, model: res.model };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
      return { ok: false, notConfigured: true, error: "خدمة الاستخراج الآلي غير مفعّلة على المنصة حالياً (مفتاح الخدمة غير صالح). أدخل الفضاءات يدوياً." };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "خدمة الاستخراج مشغولة حالياً. حاول بعد دقيقة أو أدخل الفضاءات يدوياً." };
    if (e instanceof Anthropic.BadRequestError) return { ok: false, error: "تعذر قراءة الملف آلياً (قد يكون كبيراً أو بصفحات كثيرة). ارفع صفحات المساقط فقط بصيغة PDF أو صورة أوضح." };
    if (e instanceof Anthropic.APIConnectionError) return { ok: false, error: "تعذر الاتصال بخدمة الاستخراج الآلي. حاول مجدداً." };
    if (e instanceof Anthropic.APIError) return { ok: false, error: "حدث خطأ في خدمة الاستخراج الآلي. حاول مجدداً أو أدخل الفضاءات يدوياً." };
    // غياب بيانات الاعتماد يظهر عند إنشاء العميل أو قبل الإرسال
    if (e instanceof Anthropic.AnthropicError && /api.?key|credential|auth/i.test(e.message))
      return { ok: false, notConfigured: true, error: "خدمة الاستخراج الآلي غير مفعّلة على المنصة حالياً. أدخل الفضاءات يدوياً." };
    throw e;
  }
}

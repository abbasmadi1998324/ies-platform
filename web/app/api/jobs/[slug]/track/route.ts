import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { overLimit } from "@/lib/rate-limit";

/**
 * عدّاد المشاهدات ونقرات التقديم (يُرسل من المتصفح مرة واحدة لكل جلسة). لا يُسجّل أي بيانات شخصية؛
 * والحد لكل IP يمنع تضخيم الأرقام.
 */
const J = schema.jobs;

export async function POST(request: Request, ctx: RouteContext<"/api/jobs/[slug]/track">) {
  const { slug } = await ctx.params;
  const kind = new URL(request.url).searchParams.get("k");
  if ((kind !== "view" && kind !== "whatsapp" && kind !== "email") || !/^j-[a-z0-9]{8}$/.test(slug)) return new Response(null, { status: 400 });
  if (await overLimit(`job_${kind}`, 120, 3600_000)) return new Response(null, { status: 204 });
  const set = kind === "view" ? { views: sql`${J.views} + 1` } : kind === "whatsapp" ? { whatsappClicks: sql`${J.whatsappClicks} + 1` } : { emailClicks: sql`${J.emailClicks} + 1` };
  const db = await getDb();
  await db
    .update(J)
    .set(set)
    .where(and(eq(J.slug, slug), eq(J.status, "published")));
  return new Response(null, { status: 204 });
}

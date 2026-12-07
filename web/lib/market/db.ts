import "server-only";
import { connection } from "next/server";
import { getDb } from "@/lib/db";

/** قراءات السوق تتم وقت الطلب فقط: لا تُنفذ أثناء البناء (قاعدة البيانات قد لا تكون متاحة) */
export async function requestDb() {
  await connection();
  return getDb();
}

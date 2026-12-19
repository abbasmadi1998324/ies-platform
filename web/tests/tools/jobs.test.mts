/** قسم الوظائف: التحقق من الإعلان، رقم واتساب، الحالة الظاهرة، الراتب، وبيانات Google Jobs */
import assert from "node:assert/strict";
import test from "node:test";
import { EMPTY_JOB, jobPostingLd, newSlug, normalizeWhatsapp, salaryText, validateJob, visibleStatus, whatsappLink } from "../../lib/jobs/core";

const GOVS = ["بغداد", "البصرة"];
const good = { ...EMPTY_JOB, orgName: "مكتب الرافدين", title: "مهندس مدني موقع", governorate: "بغداد", description: "متابعة أعمال التنفيذ في موقع مشروع سكني وإعداد التقارير اليومية.", applyWhatsapp: "0770 123 4567" };

test("رقم واتساب عراقي بأي صيغة يتحول إلى 9647xxxxxxxxx", () => {
  for (const s of ["07701234567", "+9647701234567", "009647701234567", "7701234567", "0770 123 4567"]) assert.equal(normalizeWhatsapp(s), "9647701234567", s);
  for (const s of ["0123", "06701234567", "077012345678", ""]) assert.equal(normalizeWhatsapp(s), null, s);
});

test("إعلان صحيح يمر وينظَّف", () => {
  const { value, errors } = validateJob(good, GOVS);
  assert.deepEqual(errors, {});
  assert.equal(value.applyWhatsapp, "9647701234567");
  assert.equal(value.applyEmail, null);
});

test("الحقول الناقصة تعطي رسائل لكل حقل", () => {
  const { errors } = validateJob({ ...EMPTY_JOB, governorate: "موسكو" }, GOVS);
  for (const k of ["orgName", "title", "governorate", "description", "applyWhatsapp"]) assert.ok(errors[k as keyof typeof errors], k);
});

test("لا يُسمح بطلب مبلغ من المتقدمين", () => {
  const { errors } = validateJob({ ...good, requirements: "يجب دفع رسوم التقديم 25 ألف" }, GOVS);
  assert.ok(errors.description);
});

test("الراتب: الأدنى أكبر من الأعلى خطأ، والنص مقروء", () => {
  assert.ok(validateJob({ ...good, salaryMin: 2_000_000, salaryMax: 1_000_000 }, GOVS).errors.salaryMax);
  assert.equal(salaryText(750_000, 1_200_000), "750 ألف – 1.2 مليون دينار شهرياً");
  assert.equal(salaryText(null, null), null);
});

test("المنشور المنتهي يظهر «منتهي»", () => {
  assert.equal(visibleStatus({ status: "published", expiresAt: new Date(Date.now() - 1000) }), "expired");
  assert.equal(visibleStatus({ status: "published", expiresAt: new Date(Date.now() + 1e6) }), "published");
  assert.equal(visibleStatus({ status: "pending", expiresAt: null }), "pending");
});

test("المعرّف القصير ورابط واتساب برسالة جاهزة", () => {
  assert.match(newSlug(), /^j-[a-z0-9]{8}$/);
  const u = whatsappLink("9647701234567", "مهندس مدني", "مكتب");
  assert.ok(u.startsWith("https://wa.me/9647701234567?text="));
  assert.ok(decodeURIComponent(u).includes("«مهندس مدني»"));
});

test("بيانات JobPosting صالحة ولا تكسر وسم script", () => {
  const ld = JSON.parse(
    jobPostingLd({ ...good, city: null, requirements: "", benefits: "", workMode: "remote", jobType: "full_time", salaryMin: 1e6, salaryMax: null, publishedAt: new Date(), expiresAt: new Date(), positions: 2, url: "https://x/careers/j-1", description: "</script><b>" }),
  );
  assert.equal(ld["@type"], "JobPosting");
  assert.equal(ld.employmentType, "FULL_TIME");
  assert.equal(ld.jobLocationType, "TELECOMMUTE");
  assert.equal(ld.baseSalary.value.minValue, 1e6);
  assert.ok(!jobPostingLd({ ...good, city: null, requirements: "", benefits: "", workMode: "onsite", jobType: "x", salaryMin: null, salaryMax: null, publishedAt: null, expiresAt: null, positions: 1, url: "u", description: "</script>" }).includes("</script"));
});

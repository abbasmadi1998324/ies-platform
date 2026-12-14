import Alert from "@/components/ui/Alert";

/** يظهر لصفحات إدارة الأدوات قبل تطبيق ترحيل 0015 — بدل أخطاء الصفحة */
export default function MigrationPending() {
  return (
    <Alert tone="warn" title="جداول الأدوات غير موجودة بعد">
      ترحيل قاعدة البيانات 0015 (جداول الأدوات) لم يُطبَّق. تعرض الصفحة القيم الافتراضية للقراءة فقط، والحفظ متوقف حتى التطبيق.
    </Alert>
  );
}

# 5. نموذج البيانات والعلاقات

قاعدة البيانات المقترحة: **PostgreSQL** (عبر Supabase). هذا تصميم منطقي للمراجعة؛ لن يُنفَّذ قبل اعتماده.

## 5.1 قرارات التصميم الأساسية

1. **جدول طلبات موحّد + جداول تفصيلية لكل خدمة.** `service_requests` يحمل ما هو مشترك (الرقم، الحالة، العميل، المهندس، المواعيد)، وكل خدمة لها جدول 1:1 (`quantity_takeoffs`، `design_reviews`، `design_requests`) للحقول المهمة للبحث والتقارير.
2. **إجابات النموذج الكاملة في `form_data` (JSONB)** مع `form_version`. الحقول التي نحتاج الفلترة أو التقارير عليها تُنسخ إلى أعمدة حقيقية. هذا يسمح بتطوير النماذج دون ترحيل قاعدة البيانات في كل مرة.
3. **التندر كيان مستقل عن الطلب** لأن دورة حياته مختلفة (نشر، عروض، ترسية)، ويرتبط اختيارياً بطلب خدمة. **العقد كيان مستقل عن التندر** (FR-301).
4. **إضافة كيان `projects`** ⚠️ (غير مذكور في الوثيقة): المشروع الواحد قد يحتاج حصراً ثم تندراً ثم عقداً. الربط بمشروع يمنع تكرار إدخال بيانات الأرض والمبنى.
5. **المستندات بإصدارات:** `documents` (المستند المنطقي) و`document_versions` (كل ملف مرفوع). لا حذف فعلي — حذف منطقي مع سجل.
6. **سجلّان منفصلان:** `request_events` (سجل تحديثات يراه العميل) و`audit_logs` (سجل تقني شامل للإدارة).
7. **إضافة `quotes`** ⚠️: حالتا "بانتظار عرض السعر" و"بانتظار موافقة العميل" تتطلبان كيان عرض سعر.
8. **المعرّفات:** UUID داخلياً، ورقم مقروء للطلبات والتندرات والعقود.

## 5.2 مخطط العلاقات (الأساسي)

```mermaid
erDiagram
  profiles ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  companies ||--o{ company_members : has
  profiles ||--o{ company_members : belongs
  profiles ||--o{ projects : owns
  projects ||--o{ service_requests : groups
  service_types ||--o{ service_requests : typed
  profiles ||--o{ service_requests : "client"
  service_requests ||--o| quantity_takeoffs : details
  service_requests ||--o| design_reviews : details
  service_requests ||--o| design_requests : details
  quantity_takeoffs ||--o{ quantity_items : contains
  design_reviews ||--o{ review_comments : contains
  service_requests ||--o{ assignments : has
  service_requests ||--o{ quotes : has
  service_requests ||--o{ request_events : logs
  service_requests ||--o{ request_messages : has
  service_requests ||--o{ documents : has
  documents ||--o{ document_versions : versions
  service_requests ||--o{ deliverables : produces
  projects ||--o{ tenders : has
  tenders ||--o{ tender_items : contains
  item_templates ||--o{ tender_items : shapes
  tenders ||--o{ bids : receives
  companies ||--o{ bids : submits
  bids ||--o{ bid_items : prices
  tenders ||--o{ contracts : awards
  bids ||--o| contracts : basis
  contracts ||--o{ contract_sections : has
  contracts ||--o{ contract_items : has
  contracts ||--o{ contract_approvals : approved_by
  profiles ||--o{ notifications : receives
```

## 5.3 الكيانات

### الهوية والصلاحيات

| الجدول | الأعمدة الرئيسية | ملاحظات |
|---|---|---|
| `profiles` | `id` (= auth.users.id) · `full_name` · `phone` (فريد) · `email` · `default_governorate` · `is_active` · `created_at` | `users` تديره Supabase Auth |
| `roles` | `code` (PK: client, engineer, qa_reviewer, contractor, admin) · `name_ar` | |
| `user_roles` | `user_id` · `role_code` · `granted_by` · `granted_at` | المستخدم قد يملك أكثر من دور |
| `companies` | `id` · `name` · `type` (contractor, design_office, supplier) · `registration_no` · `governorate` · `verified_at` · `verified_by` | |
| `company_members` | `company_id` · `user_id` · `member_role` (owner, member) | |
| `engineer_profiles` | `user_id` · `disciplines[]` · `union_membership_no` ⚠️ · `capacity` | |

### المشاريع والطلبات

| الجدول | الأعمدة الرئيسية |
|---|---|
| `projects` | `id` · `owner_id` · `name` · `project_type` · `governorate` · `city` · `district` · `land_area` · `built_area` · `floors` |
| `service_types` | `code` (PK: quantity_takeoff, design_review, tender, design_request) · `name_ar` · `number_prefix` (QT, DR, TN, DS) · `current_form_version` · `is_active` · `sort_order` |
| `service_requests` | `id` · `request_number` (فريد، يُولَّد عند الإرسال) · `service_type` · `client_id` · `project_id` · `status` · `form_version` · `form_data` (JSONB) · `title` · `governorate` · `due_date` · `submitted_at` · `completed_at` · `cancelled_reason` · `created_at` · `updated_at` |
| `quantity_takeoffs` | `request_id` (PK/FK) · `takeoff_mode` · `disciplines[]` · `basis` · `quantity_type` · `content_level` · `breakdown[]` · `output_formats[]` |
| `quantity_items` | `id` · `takeoff_id` · `item_no` · `description` · `unit` · `quantity` · `location_floor` · `drawing_ref` · `measurement_basis` · `assumptions` · `notes` · `waste_pct` · `unit_price` · `total` (محسوب) · `sort_order` |
| `design_reviews` | `request_id` · `drawing_types[]` · `review_types[]` · `deliverable_level` · `code_reference` |
| `review_comments` | `id` · `review_id` · `comment_no` · `discipline` · `drawing_ref` · `description` · `severity` · `impact` · `recommendation` · `resolution_status` · `created_by` |
| `design_requests` | `request_id` · `design_types[]` · `plot_number` · `land_area` · `floors` · `detail_level` · `delivery_date` |

### التشغيل

| الجدول | الأعمدة الرئيسية |
|---|---|
| `assignments` | `id` · `request_id` · `engineer_id` · `role` (lead, contributor, qa) · `assigned_by` · `due_date` · `status` · `assigned_at` |
| `quotes` | `id` · `request_id` · `amount` · `currency` (IQD) · `scope_note` · `duration_days` · `valid_until` · `status` (draft, sent, accepted, rejected, expired) · `decided_at` |
| `request_events` | `id` · `request_id` · `event_type` · `from_status` · `to_status` · `actor_id` · `message` · `visible_to_client` · `created_at` |
| `request_messages` | `id` · `request_id` · `sender_id` · `body` · `visibility` (client, internal) · `created_at` |
| `documents` | `id` · `request_id` / `tender_id` / `contract_id` (واحد منها) · `slot_key` (خانة المرفق) · `category` (input, deliverable, reference) · `discipline` · `title` · `current_version` · `is_approved` · `deleted_at` · `deleted_by` |
| `document_versions` | `id` · `document_id` · `version` · `storage_path` · `original_name` · `mime_type` · `size_bytes` · `sha256` · `scan_status` (pending, clean, rejected) · `uploaded_by` · `uploaded_at` |
| `deliverables` | `id` · `request_id` · `version` · `status` (draft, qa_pending, qa_approved, released, accepted, revision_requested) · `qa_by` · `released_at` · `client_decision_at` · `client_feedback` |
| `deliverable_files` | `deliverable_id` · `document_version_id` |

### التندرات والعقود

| الجدول | الأعمدة الرئيسية |
|---|---|
| `item_templates` | `id` · `work_group` · `name_ar` · `version` · `fields` (JSONB: تعريف الحقول) · `is_active` |
| `tenders` | `id` · `tender_number` · `owner_id` · `project_id` · `request_id` · `title` · `contract_type` · `scope_summary` · `visibility` (public, invited) · `bids_deadline` · `status` (draft, published, closed, evaluation, awarded, cancelled) |
| `tender_invitations` | `tender_id` · `company_id` · `invited_at` · `viewed_at` |
| `tender_items` | `id` · `tender_id` · `work_group` · `template_id` · `template_version` · `name` · `description` · `unit` · `quantity` · `attributes` (JSONB يُتحقق منه بالقالب) · `drawing_ref` · `sort_order` |
| `bids` | `id` · `tender_id` · `company_id` · `submitted_by` · `status` (draft, submitted, withdrawn, shortlisted, rejected, awarded) · `total_amount` · `duration_days` · `validity_days` · `technical_proposal` · `submitted_at` |
| `bid_items` | `bid_id` · `tender_item_id` · `unit_price` · `total` · `notes` |
| `contracts` | `id` · `contract_number` · `tender_id` · `bid_id` · `client_id` · `company_id` · `status` (draft, under_review, approved, signed, terminated) · `current_version` |
| `contract_sections` | `id` · `contract_id` · `version` · `section_key` · `title` · `body` · `sort_order` |
| `contract_items` | `id` · `contract_id` · `source_tender_item_id` · لقطة من بيانات البند والسعر |
| `contract_approvals` | `contract_id` · `version` · `party` (client, contractor, platform) · `user_id` · `decision` · `comment` · `decided_at` |

### عام

| الجدول | الأعمدة الرئيسية |
|---|---|
| `notifications` | `id` · `user_id` · `type` · `title` · `body` · `link` · `request_id` · `read_at` · `emailed_at` · `created_at` |
| `audit_logs` | `id` · `actor_id` · `action` · `entity_type` · `entity_id` · `before` (JSONB) · `after` (JSONB) · `ip` · `created_at` — **إضافة فقط، لا تعديل ولا حذف** |
| `reviews` | تقييمات العملاء لمقدمي الخدمة — مؤجل |
| `invoices`, `payments` | مؤجل بقرار صريح (البند 12) — يُصمَّم لاحقاً بعد المراجعة القانونية |

## 5.4 رقم الطلب

- الصيغة: `{البادئة}-{السنة}-{تسلسل من 5 أرقام}` مثل `QT-2026-00042`.
- يُولَّد **عند الإرسال** وليس عند إنشاء المسودة (لتجنب أرقام لمسودات مهجورة).
- التوليد داخل قاعدة البيانات في نفس المعاملة (جدول عدّادات لكل بادئة وسنة) لضمان عدم التكرار.

## 5.5 دورة حالات الطلب

| الحالة | الرمز | من يغيّرها إلى الحالة التالية |
|---|---|---|
| مسودة | `draft` | العميل (إرسال) |
| تم الإرسال | `submitted` | النظام تلقائياً ← بانتظار التدقيق |
| بانتظار التدقيق | `pending_screening` | الإدارة |
| بيانات ناقصة | `info_required` | العميل (استكمال) ← بانتظار التدقيق |
| بانتظار عرض السعر | `pending_quote` | الإدارة (إرسال عرض) |
| بانتظار موافقة العميل | `pending_client_approval` | العميل (قبول/رفض) |
| قيد التعيين | `assigning` | الإدارة (تعيين مهندس) |
| قيد التنفيذ | `in_progress` | المهندس (طلب مراجعة الجودة) |
| بانتظار الجودة | `pending_qa` | مراجع الجودة (اعتماد/إرجاع) |
| جاهز للتسليم | `ready_for_delivery` | الإدارة (إطلاق للعميل) |
| تم التسليم | `delivered` | العميل (قبول/طلب تعديل) أو تلقائياً بعد مدة ⚠️ |
| طلب تعديل | `revision_requested` | الإدارة/المهندس ← قيد التنفيذ |
| مكتمل | `completed` | نهائية |
| ملغي | `cancelled` | نهائية (العميل قبل الموافقة على السعر، أو الإدارة مع سبب) |

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted
  submitted --> pending_screening
  pending_screening --> info_required
  info_required --> pending_screening
  pending_screening --> pending_quote
  pending_quote --> pending_client_approval
  pending_client_approval --> assigning: قبول
  pending_client_approval --> pending_quote: طلب تعديل السعر
  assigning --> in_progress
  in_progress --> pending_qa
  pending_qa --> in_progress: إرجاع
  pending_qa --> ready_for_delivery
  ready_for_delivery --> delivered
  delivered --> completed: قبول
  delivered --> revision_requested
  revision_requested --> in_progress
  draft --> cancelled
  pending_screening --> cancelled
  pending_quote --> cancelled
  pending_client_approval --> cancelled
  completed --> [*]
  cancelled --> [*]
```

- **الانتقالات تُفرض في قاعدة البيانات** (دالة واحدة `transition_request_status`) وليس في الواجهة، وكل انتقال يكتب `request_events` و`audit_logs` ويولّد الإشعارات.

## 5.6 الصلاحيات (Row Level Security)

| الكيان | العميل | المهندس | المقاول | الإدارة |
|---|---|---|---|---|
| `service_requests` | طلباته فقط | المسندة إليه فقط | — | الكل |
| `form_data` | قراءة؛ تعديل في `draft` و`info_required` فقط | قراءة | — | قراءة/تعديل مع سجل |
| `documents` (مدخلات) | رفع وقراءة لطلباته | قراءة للمسندة | — | الكل |
| `documents` (مخرجات) | قراءة بعد `released` فقط | رفع للمسندة | — | الكل |
| `request_messages` | `visibility = client` | الكل للمسندة | — | الكل |
| `quotes` | قراءة المُرسل منها + قرار | — | — | الكل |
| `tenders` | تندراته | — | المنشورة العامة أو المدعو إليها | الكل |
| `bids` | **بعد انتهاء موعد التقديم فقط** ⚠️ | — | عروض شركته فقط | الكل |
| `contracts` | عقوده | — | عقود شركته | الكل |
| `audit_logs` | — | — | — | قراءة فقط |

- التخزين: حاوية خاصة (`private`)، المسار `requests/{request_id}/{document_id}/v{n}/{اسم آمن}`، والتحميل بروابط موقّعة صالحة لدقائق.

# Kindle Clover — บันทึกความคืบหน้าและส่งต่องาน

อัปเดต 22 ธันวาคม 2026 (Asia/Bangkok)

เอกสารนี้ใช้สำหรับ AI หรือผู้พัฒนาที่มารับช่วงต่อ โดยมี [Kindle-Clover-MVP.md](Kindle-Clover-MVP.md) เป็นข้อกำหนดหลัก และ [README.md](README.md) เป็นคู่มือการพัฒนาและทดสอบ ตรวจสอบไฟล์และสถานะจริงก่อนเริ่มงานทุกครั้ง

## 1. ข้อกำหนดการทำงาน

- พัฒนา Farm และ POS ควบคู่กันใน monorepo เดียว แบ่งงานเป็นโมดูลตาม dependency และ roadmap ใน specification
- **ขออนุญาตณัฐก่อนแก้ไขไฟล์และรันคำสั่ง shell** แจ้งขอบเขตงานที่จะทำ รอการอนุญาต แล้วดำเนินงานภายในขอบเขตที่อนุญาต ตรวจสอบและทดสอบเมื่อจบแต่ละโมดูล
- สื่อสารและรายงานผลเป็นภาษาไทย UI ภาษาไทย ใช้ THB และ Asia/Bangkok
- รักษางานที่มีอยู่ ใช้ TypeScript strict mode และ shared packages ตามขอบเขตของแต่ละ domain
- ไม่พัฒนาระบบกุ้งฝอย ไม่รวม Farm IoT, Offline POS/Sync, ระบบบัญชีเต็มรูปแบบ และการตรวจเงินโอนจากธนาคารอัตโนมัติใน MVP
- ใช้ข้อมูลจำลอง ห้ามนำ secrets หรือข้อมูลจริงใส่ seed, log หรือ repository และห้าม deploy เครื่องจริงโดยอัตโนมัติ

## 2. สถานะโดยรวม

| ช่วงตาม roadmap | งานร่วม | Farm | POS | สถานะ |
|---|---|---|---|---|
| วันที่ 1–2 | Foundation, DB, Auth, Docker, PWA, UI shell | ชนิดผัก สายพันธุ์ แปลง | หมวดหมู่ SKU ราคา | พัฒนาและทดสอบระดับโค้ดแล้ว |
| วันที่ 3 | API และ validation | รอบปลูก | รับสินค้า คงเหลือ ต้นทุนเฉลี่ย | พัฒนาและทดสอบระดับโค้ดแล้ว |
| วันที่ 4 | Validation และธุรกรรม | กิจกรรม ต้นทุน | ช่องทางขาย ตะกร้า Checkout | พัฒนาและทดสอบระดับโค้ดแล้ว |
| วันที่ 5 | Audit และ durable notifications | เก็บเกี่ยว งานประจำวัน | ประวัติบิล ใบเสร็จ ยกเลิกบิล | พัฒนาและทดสอบระดับโค้ดแล้ว; รอ Discord worker |
| วันที่ 6 | Dashboard, reports, worker | ผลผลิต ต้นทุน/kg | กำไร รายรับรายจ่าย แจ้งเตือน | งานถัดไป; มีสรุปต้นทุนต่อรอบเบื้องต้นแล้ว |
| วันที่ 7 | Acceptance tests, backup/restore, deploy guide | ทดสอบ flow ครบ | ทดสอบ flow ครบ | มี infrastructure และ tests บางส่วนแล้ว |

สถานะดังกล่าวอ้างอิงจากไฟล์ที่มีอยู่และผลทดสอบล่าสุด การมี schema ของตารางธุรกิจในฐานข้อมูลยังไม่ถือว่าโมดูลนั้นใช้งานได้ครบ

## 3. งานที่ทำเสร็จแล้ว

### 3.1 Shared foundation

- [x] npm Workspaces, Next.js App Router, React, TypeScript strict, ESLint และ Tailwind CSS 4
- [x] สองแอป `apps/farm` (port 3000) และ `apps/pos` (port 3001) พร้อม shared UI และเมนู
- [x] Prisma 7 และ PostgreSQL 17 แยก schema `shared`, `farm`, `pos` ภายใต้ migration ชุดเดียว
- [x] Schema, constraints, indexes, triggers และ seed ข้อมูลจำลอง รวมถึง schema สำหรับหลายโมดูลในอนาคต
- [x] Authentication ด้วย Auth.js Credentials, Login/Logout, JWT session, cookie และ secret แยกแอป บัญชีร่วมกันและเพิกถอน session ด้วย `session_version`
- [x] Rate limit การเข้าสู่ระบบร่วมกันใน PostgreSQL และ CLI สำหรับสร้าง/ปิดบัญชี ไม่มี public sign-up
- [x] Protected routes และ API ตรวจ session ฝั่ง server พร้อมตรวจ origin และ JSON สำหรับคำขอเขียน
- [x] Dockerfile แบบ multi-stage, Compose development/deployment, migration, health checks และ database roles แยกสิทธิ์
- [x] สคริปต์ backup และ restore test พร้อมคู่มือใน `docker/README.md`
- [x] PWA manifest, ไอคอนแยก, service worker, offline fallback และ caching เฉพาะ static assets ที่อนุญาต
- [x] Shared date utilities, decimal formatting, Zod validation และ API error handling

### 3.2 Farm

- [x] ชนิดผัก/สายพันธุ์ จำนวนวันเก็บเกี่ยว พร้อมสร้าง แก้ไข ค้นหา
- [x] แปลงดิน/ไฮโดรโปนิกส์ เปิด/ปิดใช้งาน รักษาวิธีปลูกของแปลงที่มีประวัติ
- [x] รอบปลูก สร้างแผน วันเพาะจริง วันย้ายปลูก อายุ และวันเก็บเกี่ยวอัตโนมัติหรือกำหนดเอง
- [x] Snapshot จำนวนวันเก็บเกี่ยวจากสายพันธุ์ การปิดรอบ การตรวจลำดับวันตามเวลาไทย และ idempotent creation
- [x] หน้า `/varieties`, `/plots`, `/cycles` พร้อม API และ service ของแต่ละโมดูล

- [x] กิจกรรมรดน้ำ ใส่ปุ๋ย A/B พร้อมหมายเหตุปริมาณ/หน่วย ค่า pH และ EC (mS/cm) รายรอบ
- [x] ต้นทุนวัสดุ น้ำ ไฟ ขนส่ง แบบ Decimal รวมถึงค่าเตรียมแปลงก่อนเพาะ
- [x] บันทึกผู้ทำรายการจาก Session, UUID request ID, retry payload เดิม และ conflict เมื่อข้อมูลเปลี่ยน
- [x] หน้า `/activities`, `/costs` พร้อมประวัติและ API; รองรับบันทึกย้อนหลังถึงวันปิดรอบ ตรวจไม่ให้ปิดรอบขัดกับประวัติกิจกรรม/ต้นทุน

- [x] เก็บเกี่ยวหลายครั้ง น้ำหนักใช้ได้และเสียหาย ตรวจสถานะ/ลำดับวัน ล็อกรอบและป้องกัน request ID ซ้ำ
- [x] สรุปต้นทุนสะสมและต้นทุนต่อกิโลกรัมตามรอบ คืน NULL เมื่อไม่มีผลผลิตใช้ได้ แสดงค่าชั่วคราวเมื่อรอบยังเปิด
- [x] ปฏิทินรายเดือน เลือกวัน งาน ผู้รับผิดชอบ กำหนดเวลาไทยและสถานะเสร็จ พร้อม durable notification record สำหรับ worker
- [x] หน้า `/harvests`, `/tasks` พร้อม API และ integration tests

### 3.3 POS

- [x] หมวดหมู่สินค้า SKU ราคา หน่วยฐาน จุดแจ้งเตือน และสถานะขาย
- [x] สร้างสินค้าและ stock balance ศูนย์ใน transaction เดียว รักษาหน่วยฐานและประวัติสินค้า
- [x] รับสินค้า PURCHASE/SELF_PRODUCED หลายรายการต่อใบ พร้อมต้นทุนต่อหน่วยและค่าใช้จ่ายจัดสรร
- [x] คำนวณ weighted-average cost, ยอดคงเหลือ มูลค่าสต๊อก ด้วย Decimal
- [x] รับสินค้าแบบ transaction, lock สินค้าตาม product ID, ตรวจ base unit และป้องกันรายการซ้ำด้วย `request_id` / `request_hash`
- [x] ประวัติใบรับเข้าและ stock movements พร้อม snapshot ชื่อ SKU หน่วย และผู้ทำรายการ
- [x] หน้า `/categories`, `/products`, `/inventory`, `/inventory/receive`, `/inventory/receipts`, `/inventory/receipts/[id]`, `/inventory/movements` พร้อม API

- [x] จัดการช่องทางขายและค่าธรรมเนียม PERCENT/FIXED พร้อมสถานะ และบันทึกค่าธรรมเนียมจริงในบิล
- [x] ตะกร้า ค้นหา/เลือกหมวดหมู่ จำนวนและน้ำหนัก ส่วนลด เงินสด/โอนแบบยืนยันเอง เงินทอน และหน้าแสดงบิลหลังชำระ
- [x] Checkout transaction ตรวจราคาและหน่วยจาก server ล็อกสต๊อกตาม product ID คำนวณต้นทุนจากมูลค่าคงเหลือจริง จัดสรรส่วนลดตามสัดส่วนสะสม ปัดเงินบาทเป็นสตางค์ และตัดมูลค่าคงเหลือให้เป็นศูนย์เมื่อขายหมด
- [x] บันทึกบิล รายการขาย payment, movement, balance และ low-stock outbox แบบ atomic พร้อม request ID/hash และ rollback เมื่อเกิดข้อผิดพลาด
- [x] หน้า `/channels`, `/sales/new`, `/sales/[id]` และ API GET/POST `/api/channels`, PUT `/api/channels/[id]`, POST `/api/sales`, GET `/api/sales/[id]`
- [x] ทดสอบตัวอย่างขาย 5 @ 15 ลด 5 → ยอด 70, COGS 35, คงเหลือ 15 มูลค่า 105, รับสด 100 ทอน 30, ค่าธรรมเนียม 10% = 7 รวมถึง retry, stale price, stock ไม่พอ, เงินไม่พอ, การขายตามน้ำหนัก, rollback และ authorization

- [x] ประวัติการขาย ค้นหาเลขบิล/SKU/ชื่อสินค้า กรองวันเวลาไทยและสถานะ พร้อม pagination
- [x] ใบเสร็จดิจิทัลแสดงบิลเดิม สถานะ VOIDED เหตุผล ผู้ยกเลิก เวลายกเลิก และยอดคืนเงิน
- [x] Whole-bill void แบบ atomic ล็อกบิลและสต๊อก คืนจำนวนและ COGS เดิม ยืนยันคืนเงินจริง เก็บ payment และหลักฐานเดิม ป้องกันซ้ำด้วย request ID
- [x] ทดสอบคืน 5 ชิ้น/35 บาท, คืนสต๊อกหลังรับเข้าเพิ่มเติม, rollback, retry และค้นหาบิลข้ามวันตามเวลาไทย
- [x] หน้า `/sales` และ POST `/api/sales/[id]/void` พร้อม GET history ที่ `/api/sales`

## 4. งานกำลังดำเนินการ

Roadmap วันที่ 6 เสร็จระดับโค้ดและการทดสอบแล้ว PostgreSQL 17 ผ่าน Docker Compose ใน development และฐานทดสอบแยก `kindle_clover_test` ใช้งานได้จริง

### 4.1 Farm

- [x] Dashboard งานวันนี้และค้าง รอบใกล้เก็บเกี่ยว 7 วัน ผลผลิตใช้ได้/เสีย และต้นทุนรวม
- [x] รายงานตามรอบและช่วงวันที่ที่เลือก ต้นทุนต่อ kg และสถานะปิดรอบ หน้า `/reports`

### 4.2 POS

- [x] Stock adjustment เพิ่ม/ลด และของเสีย บันทึกเหตุผลและผู้ทำรายการ ตรวจหน่วยและยอดคงเหลือ ล็อกยอดสต๊อก คำนวณต้นทุนเฉลี่ยและป้องกัน retry ซ้ำ
- [x] รายรับ/รายจ่ายอื่น แยกหมวดหมู่ ระบุวันที่ ป้องกัน request ID ซ้ำ และปฏิเสธข้อมูลอ้างอิงบิล/รับเข้าจาก client
- [x] Dashboard และรายงานช่วงวัน/เดือน ยอดขายสุทธิ COGS กำไร ค่าธรรมเนียม รายการอื่น ผลต่างปรับสต๊อก ช่องทางขาย หมวดสินค้า และสินค้าใกล้หมด
- [x] หน้า `/inventory/adjust`, `/finances`, `/reports` พร้อม protected API และประวัติสต๊อก
- [x] ทดสอบ void ข้ามวันตามเวลาไทย: คืนยอดขาย COGS และค่าธรรมเนียมในวัน void; รายการรายรับรายจ่ายที่ผูกต้นทุนสต๊อกไม่รวมซ้ำในกำไร

### 4.3 Shared worker

- [x] Discord worker ทำงานฝั่ง server ด้วย conditional claim ตรวจ dueAt/doneAt ล่าสุดและสต๊อกล่าสุดก่อนส่ง
- [x] UNKNOWN สำหรับผลส่งไม่ชัดเจนหรือ claim ค้าง และไม่ส่งซ้ำอัตโนมัติ
- [x] ทดสอบ worker สองตัวแข่งขันบน PostgreSQL จริง และทดสอบผลส่ง UNKNOWN ด้วย mock
- [x] คำสั่ง `npm run worker` และ production Compose profile notifications
- [ ] ทดสอบส่งเข้า Discord จริงเมื่อมี webhook ของผู้ใช้ และเพิ่มสรุปประจำวันหากต้องการหลัง MVP

## 5. งานที่ต้องทำต่อจากชุดปัจจุบัน

### เตรียมใช้งานจริง (Roadmap วันที่ 7)

- [x] ทดสอบ Farm flow ผ่านฟอร์มจริงใน Chrome: เพาะ ย้าย กิจกรรม/ต้นทุน 75 บาท เก็บสองครั้ง 5 kg เสีย 0.5 kg ปิดรอบ และรายงานต้นทุน 15 บาท/kg
- [x] ทดสอบ POS flow ผ่านฟอร์มจริงใน Chrome ที่ viewport iPhone 13: รับ 20 ชิ้นมูลค่า 140 บาท ขายสุทธิ 70 บาท COGS 35 ค่าธรรมเนียม 7 คืนบิล ปรับของเสีย 2 ชิ้น คงเหลือ 18 มูลค่า 126 และรายจ่ายอื่น 10 บาท
- [x] ทดสอบ migration ฐานเปล่าบน PostgreSQL 17 จริง และ concurrency tests รับเข้า/ขาย/void/worker ในฐานแยก
- [x] ทดสอบล็อกอินและเปิดหน้า dashboard/report/finance/adjustment ผ่าน HTTP จริงด้วยบัญชีทดสอบชั่วคราว
- [x] Docker production images build และ healthy ทั้ง linux/arm64 และ linux/amd64 (emulation บน Mac); migration 4 รายการและ role grants จริงแยก Farm/POS/Backup
- [x] Backup ผ่าน role อ่านอย่างเดียว และ restore ใน PostgreSQL tmpfs แยก ตรวจจำนวนแถวและ content digest หลังตั้ง timezone UTC ตรงกันทุก 24 ตารางรวม migration history
- [x] Login/API สองบัญชี Owner/Member เห็นข้อมูลเดียวกัน แต่ session แยกแอป, anonymous API 401, cross-origin write 403
- [x] Chrome เดสก์ท็อปและ viewport iPhone 13 ผ่าน HTTPS proxy local: secure HttpOnly session cookie, service worker, manifest standalone, cache เฉพาะ static, offline fallback และหน้าไม่ล้น viewport
- [x] ตรวจ dependency และ UI: npm audit 0 vulnerabilities, Next/React/TypeScript/Tailwind/Lucide/Zod/Prisma/Auth.js ใช้งานจริง; UI ใช้ shared components ที่เขียนเอง ยังไม่มี shadcn/ui
- [ ] ทดสอบติดตั้ง PWA และ flow บน iPhone จริงผ่าน HTTPS domain จริง
- [ ] ยืนยันความเข้ากันได้และพื้นที่สำรองบน Mini PC/Xpenology, Cloudflare Tunnel และ access policy ของเครื่องจริงก่อน deploy

### หลัง flow หลักของทั้งสองแอปผ่าน

- [ ] Farm → POS explicit transfer จากรอบปิด พร้อมต้นทุนสุดท้าย ตรวจยอดโอนคงเหลือ transfer ID แบบ unique และสถานะ PENDING/COMPLETED/FAILED ไม่เพิ่มต้นทุนภายนอกซ้ำ
- [ ] Bakery recipe, costing, production batches และการแปลงหน่วย/บรรจุกล่องพร้อมตัด stock ต้นทาง
- [ ] CSV export, Discord daily summary, รายงานหรือรูปแบบใบเสร็จเพิ่มเติมตามลำดับความสำคัญของผู้ใช้

## 6. จุดเริ่มอ่านโค้ดสำหรับ AI ตัวถัดไป

| ตำแหน่ง | หน้าที่ |
|---|---|
| `packages/database/prisma/schema.prisma` | แบบข้อมูลทั้งหมด |
| `packages/database/prisma/migrations/` | migration SQL และ constraints/triggers ที่ต้องรักษา |
| `packages/database/src/catalog/common.ts` | CatalogError, parseCatalogInput, catalogWrite และการแปลงข้อผิดพลาด Prisma |
| `packages/database/src/farm/cycles.ts` | รอบปลูก การล็อก การตรวจประวัติ และ idempotency |
| `packages/database/src/farm/logs.ts` | กิจกรรมและต้นทุน การเทียบ payload เดิม และการล็อกรอบปลูก |
| `packages/database/src/farm/harvests.ts` | เก็บเกี่ยวหลายครั้ง, request ID, สรุปต้นทุนต่อกิโลกรัม |
| `packages/database/src/farm/tasks.ts` | งาน/ปฏิทินและ durable notifications |
| `packages/database/src/pos/sales.ts` | ช่องทางขาย Checkout, history, void แบบ transaction พร้อม outbox |
| `packages/database/src/pos/stock.ts` | StockDecimal, stockTotals, receiptLineValue, lockStockBalances ใช้ซ้ำใน Checkout/void/adjustment |
| `packages/database/src/pos/adjustments.ts` | ปรับสต๊อกและของเสีย ต้นทุนและ idempotency |
| `packages/database/src/pos/finances.ts` | รายรับรายจ่ายและรายงานวัน/เดือน |
| `packages/database/src/notifications/worker.ts` | Conditional claim, Discord sender และการตรวจสถานะล่าสุด |
| `packages/database/src/pos/inventory.ts` | ตัวอย่าง transaction, request hash, retry และ snapshots |
| `packages/shared/src/catalog.ts` | authenticatedJson และ catalogHandlers ตรวจ session/origin และ error response |
| `packages/shared/src/dates.ts` | การคำนวณวันและแสดงผลตามประเทศไทย |
| `packages/validation/src/` | Zod schemas และ decimal strings |
| `apps/farm/auth.ts`, `apps/pos/auth.ts` | getCurrentUser, requireUser และ auth ของแต่ละแอป |
| `apps/*/app/(protected)/` | หน้า UI ที่ต้องยืนยันตัวตน |
| `apps/pos/app/(protected)/inventory/receive/receipt-form.tsx` | ตัวอย่างฟอร์มธุรกรรมหลายบรรทัดและการ retry |
| `packages/ui/src/` | AppShell, navigation, CatalogScreen และ shared styles |
| `packages/pwa/src/worker.ts` | กฎ static-only caching และ cache version แยกแอป |
| `packages/validation/src/operations.ts` | Validation สำหรับกิจกรรม ต้นทุน ช่องทางขาย และ Checkout |
| `packages/database/tests/operations.test.ts` | Integration tests สำหรับกิจกรรม ต้นทุน Checkout และ rollback |
| `packages/database/tests/harvests-tasks.test.ts` | Integration tests สำหรับเก็บเกี่ยว/งาน/ต้นทุน |
| `packages/database/tests/void.test.ts` | Integration tests สำหรับ void และประวัติบิล |
| `packages/database/tests/sales-postgres.test.ts` | Concurrency test บน PostgreSQL จริง (ต้องตั้ง TEST_DATABASE_URL) |
| `packages/database/tests/helpers/embedded-prisma.ts` | Integration test fixture ด้วย PGlite/Prisma |
| `docker/README.md` | Deployment, roles, backup/restore |

### ข้อควรระวังด้านข้อมูลและธุรกรรม

- Migration ปัจจุบันเพิ่ม `202612220004_stock_adjustment` จากสาม migration เดิม ให้เพิ่ม migration ใหม่เมื่อเปลี่ยน schema และปรับ tests/เอกสารที่เกี่ยวข้อง
- Migration มี trigger สำหรับประวัติการขายและสต๊อก ตรวจข้อจำกัดก่อนออกแบบ checkout/void โดยเฉพาะ sales ที่ยอมให้เปลี่ยนสถานะตามกติกาเท่านั้น ต้องสร้างยอดบิลสุดท้ายให้ถูกต้องใน transaction
- `lockStockBalances` ล็อกยอดและสินค้าเรียงตาม ID และรองรับข้อมูลเดิมที่ยังไม่มี balance เมื่อไม่มีประวัติ หลีกเลี่ยงการสลับลำดับ lock กับ inventory/catalog
- ราคาต่อหน่วย decimal(16,6), จำนวน decimal(12,3), มูลค่าและ COGS decimal(24,6), ต้นทุนเฉลี่ย decimal(24,12), เงินในบิล decimal(12,2) ใช้ `StockDecimal` และ ROUND_HALF_UP ตามกติกาที่มีอยู่
- หน้า protected ทุกหน้าเรียก `requireUser()` ก่อนอ่านข้อมูล และ API ใหม่ใช้ `authenticatedJson` ตามตัวอย่างเดิม คำขอเขียนอ่าน actor จาก session และใช้ `Cache-Control: no-store` ตรวจรายการ headers ใน `next.config.ts` เมื่อเพิ่มเส้นทาง
- Farm และ POS เป็นเจ้าของข้อมูลคนละ domain ใช้ขอบเขต API/บริการที่ชัดเจนสำหรับการเชื่อมในอนาคต
- Service Worker เก็บเฉพาะ static assets ที่อนุญาต ข้อมูลส่วนตัว API และ RSC ใช้ network เท่านั้น

## 7. ผลการทดสอบล่าสุดและข้อจำกัด

ผลจากรอบ Roadmap วันที่ 7 (ทดสอบ UI, Docker production และ backup/restore จริงในเครื่องพัฒนา)

| คำสั่ง/การตรวจสอบ | ผลล่าสุด |
|---|---|
| `npm run typecheck` | ผ่านทั้งสองแอปและ packages |
| `npm run lint` | ผ่าน |
| `npm test` | ผ่าน 59 tests, ข้าม 0 tests เมื่อกำหนด TEST_DATABASE_URL |
| `DOCKER_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npm run build` | production standalone build ทั้งสองแอปผ่าน |
| PostgreSQL จริงพร้อมกัน | ผ่านใบรับสินค้า checkout void และ worker ในฐานทดสอบแยก |
| Docker production และ browser | ทั้ง ARM64/AMD64 healthy; Chrome ผ่าน workflow และ PWA HTTPS local; backup/restore ตรง 24 ตาราง; ยังรอ iPhone จริงและ Cloudflare Tunnel |

ข้อจำกัดของสภาพแวดล้อมรอบก่อน

- Docker socket, การเปิด local listening port และการเชื่อมต่อ npm registry ถูกจำกัด จึงใช้ PGlite ทดสอบ database logic และ transaction แบบ sequential พร้อมตรวจ build artifacts แทนการเปิดเว็บจริง
- npm Workspaces และ Node test runner ถูกเลือกให้เหมาะกับ dependencies ที่มีใน cache; ใช้ `npm install` ตามปกติเมื่อ registry เข้าถึงได้ หากอยู่ใน sandbox เดิมเคยใช้ cache สำรอง `/private/tmp/kindle-npm.uT9eJv` และ Prisma schema engine ใน `/private/tmp/kindle-prisma.pFDIk4/` (ตรวจว่ามีอยู่ก่อนใช้ เพราะเป็นไฟล์ชั่วคราว)
- Tailwind production build มี prebuild CSS script เพื่อหลีกเลี่ยงข้อจำกัด local port ของ loader UI ใช้ component ที่เขียนเองและยังไม่มี shadcn/ui
- Git repository อยู่บน branch `main` และมี remote `origin` ของ GitHub (`nuttapong1996/KindleCloverApp`) แล้ว ใช้ `git status`, `git fetch origin main` และตรวจความแตกต่างก่อน commit/push ตามปกติ ประวัติ Foundation, Farm, POS และเอกสารเดิมถูกนำเข้าเรียบร้อยแล้ว


## 8. คำสั่งตรวจสอบหลังจบโมดูล

ใช้หลังได้รับอนุญาตให้รัน shell แล้ว ดู README สำหรับการตั้งค่า env และบัญชีทดสอบ

```sh
npm run db:validate
npm run db:generate
npm run typecheck
npm run lint
npm test
DOCKER_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npm run build
```

สำหรับการแข่งขัน transaction บน PostgreSQL จริง ให้ตั้ง `TEST_DATABASE_URL` เป็นฐานทดสอบแยกที่ชื่อลงท้าย `_test` ตาม README และรัน migration ด้วย role เจ้าของฐานข้อมูลก่อนทดสอบ

```sh
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
npm run test:db
```

## 9. วิธีอัปเดตบันทึกนี้เมื่อส่งต่องานครั้งถัดไป

1. อ่าน specification และส่วนที่เกี่ยวข้องในไฟล์นี้ ตรวจสถานะโค้ดล่าสุดและข้อกำหนดของผู้ใช้ก่อนแก้ไขหรือรันคำสั่ง
2. ทำงานในหัวข้อ 4 ทีละชุดของ Farm/POS ตามที่ได้รับอนุญาต และทดสอบ flow จริงเท่าที่สภาพแวดล้อมรองรับ
3. ย้ายรายการที่ทำเสร็จและตรวจแล้วไปหัวข้อ 3 ปรับ roadmap และระบุไฟล์หรือ API สำคัญที่เพิ่มขึ้น
4. บันทึกผลทดสอบจริง จำนวนผ่าน/ข้าม/ล้มเหลว สิ่งที่ยังตรวจไม่ได้ และข้อจำกัดใหม่ แยกงานที่เสร็จจากงานที่เพียงมี schema
5. ระบุโมดูลถัดไปพร้อมขั้นตอนและ dependency ที่จำเป็น แล้วขออนุญาตผู้ใช้สำหรับชุดงานถัดไป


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

Roadmap วันที่ 5 เสร็จระดับโค้ดและชุดทดสอบแล้ว งานถัดไปคือ stock adjustment, รายรับรายจ่าย, dashboard/report และ Discord worker ตาม dependency ของทั้งสองแอป ให้เริ่มเมื่อได้รับอนุญาต

### 4.1 Farm

- [ ] Dashboard งานวันนี้ รอบใกล้เก็บเกี่ยว และผลผลิต/ต้นทุน
- [ ] รายงานผลผลิตและต้นทุนตามรอบและช่วงเวลา โดยใช้ summary ที่มีอยู่

### 4.2 POS

- [ ] Stock adjustment และของเสียพร้อมเหตุผล ผู้บันทึก ป้องกัน retry และล็อกสต๊อก
- [ ] รายรับอื่น รายจ่ายอื่น แยกหมวด ป้องกันต้นทุน stock และการคืนเงินถูกนับซ้ำ
- [ ] Dashboard รายงานยอดสุทธิ COGS กำไร ค่าธรรมเนียม รายรับรายจ่ายและสินค้าใกล้หมด

### 4.3 Shared worker

- [ ] ส่ง Discord ฝั่ง server ใช้ durable records และ conditional claim ตรวจ dueAt/doneAt ของงานล่าสุดและสต๊อกล่าสุดก่อนส่ง
- [ ] กำหนดสถานะ UNKNOWN เมื่อผลส่งไม่แน่ชัด ไม่ส่งซ้ำอัตโนมัติ ทดสอบ worker แข่งขันและ Discord ล่ม

## 5. งานที่ต้องทำต่อจากชุดปัจจุบัน

### Farm

- [ ] ส่งแจ้งเตือนงานผ่าน Discord worker
- [ ] Dashboard งานวันนี้ รอบใกล้เก็บเกี่ยว ผลผลิตและต้นทุนสะสม
- [ ] รายงานแยกรอบและต้นทุนต่อ kg (ต้นทุนรวม ÷ ผลผลิตใช้ได้รวม; ไม่มีผลผลิตคืน NULL; ก่อนปิดรอบเป็นค่าชั่วคราว)
- [ ] ทดสอบ flow เพาะ → ย้าย → กิจกรรม/ต้นทุน → เก็บหลายครั้ง → ปิดรอบ ตาม acceptance tests

### POS

- [ ] Stock adjustment และของเสีย พร้อมประวัติและเหตุผล
- [ ] รายรับอื่น รายจ่ายอื่น แยกหมวด ป้องกันต้นทุนที่รวมใน stock ถูกหักซ้ำ
- [ ] Dashboard/รายงานวัน เดือน หมวดหมู่ ช่องทางขาย ยอดขายสุทธิ COGS กำไรขั้นต้น ค่าธรรมเนียม กำไรจากรายการที่บันทึก และสินค้าใกล้หมด
- [ ] ทดสอบ void ข้ามวันและการสรุปวันตาม Asia/Bangkok ทดสอบ checkout/void พร้อมกันกับ PostgreSQL จริง

### งานร่วมและเตรียมใช้งานจริง

- [ ] Internal worker สำหรับ Discord และงานตามเวลา ใช้ durable records/outbox, conditional claim, dedupe และ UNKNOWN เมื่อผลส่งไม่แน่ชัด หลีกเลี่ยงการส่งซ้ำอัตโนมัติในกรณีดังกล่าว
- [ ] แจ้งเตือนงาน Farm, สินค้าใกล้หมด POS และสรุปประจำวันตามลำดับความสำคัญ
- [ ] ทดสอบ worker สองตัวแข่งขันกัน Discord ล่ม และความเป็นอิสระระหว่างการแจ้งเตือนกับ transaction ธุรกิจ
- [ ] ทดสอบ Docker Compose จริง, migration ฐานเปล่า, seed, DB roles, การสำรองและ restore ในฐานแยก
- [ ] ทดสอบ Login/API สองบัญชีบนฐานจริง ทดสอบ PWA บน iPhone และคอมพิวเตอร์ผ่าน HTTPS ตรวจ cache, offline, session และ UI responsive
- [ ] ตรวจ security และ production readiness บน Mini PC/Xpenology/Cloudflare Tunnel ตาม specification ก่อนขออนุญาต deploy
- [ ] ตรวจ dependency/UI ตาม stack ที่กำหนด (Lucide ใช้งานแล้ว ส่วน shadcn/ui ยังรอ dependency จาก registry)

### หลัง flow หลักของทั้งสองแอปผ่าน

- [ ] Farm → POS explicit transfer จากรอบปิด พร้อมต้นทุนสุดท้าย ตรวจยอดโอนคงเหลือ transfer ID แบบ unique และสถานะ PENDING/COMPLETED/FAILED ไม่เพิ่มต้นทุนภายนอกซ้ำ
- [ ] Bakery recipe, costing, production batches และการแปลงหน่วย/บรรจุกล่องพร้อมตัด stock ต้นทาง
- [ ] CSV export, รายงานหรือรูปแบบใบเสร็จเพิ่มเติมตามลำดับความสำคัญของผู้ใช้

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

- Migration ปัจจุบันมี `202612220001_initial`, `202612220002_auth`, `202612220003_cycles_inventory` ให้เพิ่ม migration ใหม่เมื่อเปลี่ยน schema และปรับ tests/เอกสารที่เกี่ยวข้อง
- Migration มี trigger สำหรับประวัติการขายและสต๊อก ตรวจข้อจำกัดก่อนออกแบบ checkout/void โดยเฉพาะ sales ที่ยอมให้เปลี่ยนสถานะตามกติกาเท่านั้น ต้องสร้างยอดบิลสุดท้ายให้ถูกต้องใน transaction
- `lockStockBalances` ล็อกยอดและสินค้าเรียงตาม ID และรองรับข้อมูลเดิมที่ยังไม่มี balance เมื่อไม่มีประวัติ หลีกเลี่ยงการสลับลำดับ lock กับ inventory/catalog
- ราคาต่อหน่วย decimal(16,6), จำนวน decimal(12,3), มูลค่าและ COGS decimal(24,6), ต้นทุนเฉลี่ย decimal(24,12), เงินในบิล decimal(12,2) ใช้ `StockDecimal` และ ROUND_HALF_UP ตามกติกาที่มีอยู่
- หน้า protected ทุกหน้าเรียก `requireUser()` ก่อนอ่านข้อมูล และ API ใหม่ใช้ `authenticatedJson` ตามตัวอย่างเดิม คำขอเขียนอ่าน actor จาก session และใช้ `Cache-Control: no-store` ตรวจรายการ headers ใน `next.config.ts` เมื่อเพิ่มเส้นทาง
- Farm และ POS เป็นเจ้าของข้อมูลคนละ domain ใช้ขอบเขต API/บริการที่ชัดเจนสำหรับการเชื่อมในอนาคต
- Service Worker เก็บเฉพาะ static assets ที่อนุญาต ข้อมูลส่วนตัว API และ RSC ใช้ network เท่านั้น

## 7. ผลการทดสอบล่าสุดและข้อจำกัด

ผลจากรอบที่จบโมดูลเก็บเกี่ยว/งาน Farm และประวัติ/ยกเลิกบิล POS

| คำสั่ง/การตรวจสอบ | ผลล่าสุด |
|---|---|
| `npm run typecheck` | ผ่านทั้งสองแอปและ packages |
| `npm run lint` | ผ่าน |
| `npm test` | ผ่าน 54 tests, ข้าม 3 tests |
| `DOCKER_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npm run build` | production standalone build ทั้งสองแอปผ่าน |
| PostgreSQL จริงพร้อมกัน | ยังไม่ผ่านการตรวจสอบจริง; ข้าม tests ของใบรับสินค้า, checkout และ void เนื่องจากไม่มี TEST_DATABASE_URL ที่เข้าถึงได้ |
| Docker daemon, restore, browser และ iPhone จริง | ยังรอทดสอบ |

ข้อจำกัดของสภาพแวดล้อมรอบก่อน

- Docker socket, การเปิด local listening port และการเชื่อมต่อ npm registry ถูกจำกัด จึงใช้ PGlite ทดสอบ database logic และ transaction แบบ sequential พร้อมตรวจ build artifacts แทนการเปิดเว็บจริง
- npm Workspaces และ Node test runner ถูกเลือกให้เหมาะกับ dependencies ที่มีใน cache; ใช้ `npm install` ตามปกติเมื่อ registry เข้าถึงได้ หากอยู่ใน sandbox เดิมเคยใช้ cache สำรอง `/private/tmp/kindle-npm.uT9eJv` และ Prisma schema engine ใน `/private/tmp/kindle-prisma.pFDIk4/` (ตรวจว่ามีอยู่ก่อนใช้ เพราะเป็นไฟล์ชั่วคราว)
- Tailwind production build มี prebuild CSS script เพื่อหลีกเลี่ยงข้อจำกัด local port ของ loader ส่วน shadcn/ui ยังรอ dependency จาก registry
- Git repository จริงอยู่บน branch main แต่ยังไม่มี commit หรือ remote; `git add` ถูกปฏิเสธเพราะเขียน `.git/index.lock` ไม่ได้, GitHub token ใช้ไม่ได้ และเชื่อม API ไม่สำเร็จ ผู้ใช้อนุญาตให้ commit แยกและ push ขึ้น GitHub รวมถึงสร้าง repo ชื่อ KindleCloverApp หากไม่พบ เมื่อสิทธิ์และการเชื่อมต่อพร้อม ให้นำประวัติ commit ที่เตรียมไว้จาก Git bundle เข้า repository เดิมก่อน push
- เตรียม commit ใน repository ชั่วคราวและตรวจว่า snapshot สุดท้ายตรงกับไฟล์โปรเจกต์ทั้งหมดที่ Git จะ track (ยกเว้นไฟล์ที่ ignore) พร้อมตรวจ `git bundle verify` แล้ว ไฟล์อยู่ที่ `/private/var/folders/12/2dthwm_x7tj7ynwgbt_pytnh0000gn/T/KindleCloverApp-commits-zptifce4/KindleCloverApp.bundle` ซึ่งเป็นพื้นที่ชั่วคราว ควรเก็บไฟล์ bundle ไว้จนกว่าจะนำเข้าประวัติสำเร็จ
- ประวัติใน bundle มี 4 commits ได้แก่ Foundation ถึง Checkout, Farm harvest/tasks, POS history/void และเอกสาร หาก repository เดิมยังไม่มี commit และมีสิทธิ์เขียน `.git` ให้ตรวจไฟล์ปัจจุบัน แล้วใช้ `git fetch <bundle-path> refs/heads/main` และ `git reset --mixed FETCH_HEAD` เพื่อนำประวัติเข้าโดยรักษาไฟล์ใน working tree จากนั้นตรวจ `git status` และยืนยัน GitHub authentication/remote ก่อน push หรือสร้าง private repository หากตรวจแล้วไม่พบ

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


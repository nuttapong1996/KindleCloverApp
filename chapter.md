# Kindle Clover — บันทึกความคืบหน้าและส่งต่องาน

อัปเดต 23 ธันวาคม 2026 (Asia/Bangkok)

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
| วันที่ 5 | Audit และ durable notifications | เก็บเกี่ยว งานประจำวัน | ประวัติบิล ใบเสร็จ ยกเลิกบิล | พัฒนาและทดสอบระดับโค้ดแล้ว |
| วันที่ 6 | Dashboard, reports, worker | ผลผลิต ต้นทุน/kg | กำไร รายรับรายจ่าย แจ้งเตือน | พัฒนาและทดสอบระดับโค้ดแล้ว |
| วันที่ 7 | Acceptance tests, backup/restore, deploy guide | ทดสอบ flow ครบ | ทดสอบ flow ครบ | ผ่านการทดสอบในเครื่อง รออุปกรณ์และ deployment จริง |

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
- [x] หน้า `/activities`, `/costs` พร้อมประวัติและ API; รองรับบันทึกย้อนหลังถึงวันปิดรอบ (ต้นทุนถูกล็อกเมื่อโอนผลผลิตสำเร็จ) ตรวจไม่ให้ปิดรอบขัดกับประวัติกิจกรรม/ต้นทุน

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

### 3.4 Farm → POS

- [x] Farm → POS explicit transfer จากรอบปิด พร้อมต้นทุนสุดท้าย ตรวจยอดโอนคงเหลือ transfer ID แบบ unique และสถานะ PENDING/COMPLETED/FAILED ไม่เพิ่มต้นทุนภายนอกซ้ำ
- [x] หน้า POS `/inventory/transfers` และ protected GET/POST API; เลือก SKU หน่วย KG, ตรวจต้นทุนที่แสดง, บันทึกใบรับและ movement ใน transaction เดียว, กู้คำขอ PENDING จากประวัติ
- [x] ต้นทุนรอบปลูกถูกล็อกเมื่อมี transfer สำเร็จครั้งแรก ป้องกันการบันทึกย้อนหลังที่ทำให้ต้นทุน POS เปลี่ยน; Farm ยังเก็บประวัติต้นทุนเดิม
- [x] Migration `202612230001_farm_transfer` เพิ่มตาราง POS และ read-only views ข้าม domain พร้อมฟังก์ชันล็อกรอบที่จำกัดสิทธิ์; ใช้ใน development และฐานทดสอบแยกแล้ว
- [x] ทดสอบ Chrome viewport iPhone 13 ผ่าน production standalone ในฐานทดสอบแยก: ต้นทุน 75 บาท ผลผลิต 5 kg โอน 2 kg ได้ใบรับ 30 บาท คงเหลือโอนได้ 3 kg; ตรวจประวัติและยอดสต๊อก พร้อม anonymous API 401, cross-origin POST 403

### 3.5 Bakery recipe & costing

- [x] สูตรเบเกอรี่และแปลงหน่วยแบบเก็บประวัติ เปิด/ปิดสูตร สร้างรุ่นใหม่เมื่อแก้สูตร รองรับ SKU วัตถุดิบปิดขายและหน่วยฐาน KG/PIECE/BOX/PACK
- [x] ประมาณต้นทุนวัตถุดิบต่อสูตรและต่อหน่วยจากคลัง แสดงราคาขายปัจจุบัน บันทึกรอบผลิตตามจำนวนครั้ง ผลผลิตมาตรฐาน ผลผลิตดี/เสียจริงและต้นทุนเพิ่ม 5 หมวด
- [x] ตัดวัตถุดิบและรับสินค้าสำเร็จรูปแบบ atomic ด้วยต้นทุนเฉลี่ยจริง มูลค่ารวมเต็มความละเอียด ไม่เพิ่มรายการเงินสดซ้ำ; กรณีเสียทั้งหมดรับรู้ต้นทุนในรายงานกำไร
- [x] สูตรบรรจุบังคับผลผลิตดีและเสียรวมตรงตามจำนวนมาตรฐาน พร้อมตัด SKU ต้นทาง ป้องกันการบันทึกสต๊อกซ้ำ
- [x] ล็อกสูตรและสต๊อกตามลำดับ ID, request ID/hash, rollback, snapshot รอบผลิต, low-stock outbox สำหรับ SKU เปิดขาย และประวัติ stock movement เชื่อมรายละเอียดรอบผลิต
- [x] Migration `202612230002_bakery` และหน้า `/bakery`, `/bakery/production`, `/bakery/production/<id>` พร้อม protected API; ลง migration development และฐานทดสอบแยกแล้ว
- [x] ทดสอบ Chrome production standalone viewport iPhone 13 ในฐานทดสอบแยก: สร้างสูตรจริง ผลิตคุกกี้ 8 ชิ้นดี 2 ชิ้นเสีย ต้นทุน 30 บาท บรรจุ 6 ชิ้นกับกล่อง 1 ใบ ได้ 1 กล่อง 24.50 บาท คงเหลือคุกกี้ 2 ชิ้นมูลค่า 7.50 บาท; 401/403 ผ่าน

### 3.6 CSV และ Discord daily summary

- [x] ปุ่มส่งออก CSV ในหน้ารายงาน Farm/POS ใช้ช่วงวันที่ที่แสดง มี UTF-8 BOM หัวตารางไทย decimal เต็มความละเอียดและป้องกันข้อความที่เป็นสูตรสเปรดชีต; protected GET API /api/reports/csv, no-store, ตรวจช่วงวันที่
- [x] Farm export ผลผลิตและต้นทุนแต่ละรอบ ทุกช่วงเวลาหรือช่วงที่เลือก; POS export ยอดรวม แยกหมวดสินค้า ช่องทางขาย และหมวดรายรับรายจ่าย
- [x] Worker สรุปวันก่อนหน้าตาม Asia/Bangkok กำหนดเวลา DISCORD_DAILY_SUMMARY_TIME (ตัวอย่าง 08:00) ส่งผ่าน webhook ของแต่ละแอปเมื่อเปิดใช้งาน
- [x] Migration 202612230003_daily_summary เพิ่ม durable daily summary แยก schema มีวันที่ unique, content snapshot, conditional claim และ UNKNOWN หากผลส่งไม่ชัดเจน; ใช้ใน development และฐานทดสอบแล้ว
- [x] ทดสอบการดาวน์โหลด CSV ผ่าน Chrome production standalone บน viewport iPhone 13 ทั้งสองแอป ตรวจ UTF-8 BOM, ช่วงวันที่, ข้อมูลจริงจาก fixture, การป้องกันสูตร, 401, 400 และ Cache-Control
- [x] ทดสอบ mock Discord ข้อมูลวันก่อนหน้า, เวลาไทยข้ามปี/วันที่ 29 ก.พ., การกู้คำขอ PENDING, stale claim และ worker สองตัวบน PostgreSQL จริงส่งสรุปเดียวกันครั้งเดียว; ยังรอ webhook จริงของผู้ใช้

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
- [ ] ทดสอบส่งเข้า Discord จริงเมื่อมี webhook ของผู้ใช้

## 5. งานที่ต้องทำต่อจากชุดปัจจุบัน

### เตรียมใช้งานจริง (Roadmap วันที่ 7)

- [x] ทดสอบ Farm flow ผ่านฟอร์มจริงใน Chrome: เพาะ ย้าย กิจกรรม/ต้นทุน 75 บาท เก็บสองครั้ง 5 kg เสีย 0.5 kg ปิดรอบ และรายงานต้นทุน 15 บาท/kg
- [x] ทดสอบ POS flow ผ่านฟอร์มจริงใน Chrome ที่ viewport iPhone 13: รับ 20 ชิ้นมูลค่า 140 บาท ขายสุทธิ 70 บาท COGS 35 ค่าธรรมเนียม 7 คืนบิล ปรับของเสีย 2 ชิ้น คงเหลือ 18 มูลค่า 126 และรายจ่ายอื่น 10 บาท
- [x] ทดสอบ migration ฐานเปล่าบน PostgreSQL 17 จริง และ concurrency tests รับเข้า/ขาย/void/worker ในฐานแยก
- [x] ทดสอบล็อกอินและเปิดหน้า dashboard/report/finance/adjustment ผ่าน HTTP จริงด้วยบัญชีทดสอบชั่วคราว
- [x] Docker production images build และ healthy ทั้ง linux/arm64 และ linux/amd64 (emulation บน Mac); migration ทั้ง 7 รายการและ role grants จริงแยก Farm/POS/Backup; อัปเกรดฐาน ARM64 เดิมจาก 4 เป็น 7 migrations และติดตั้งใหม่บน AMD64 (รวม PostgreSQL x86_64) ผ่าน
- [x] Backup ผ่าน role อ่านอย่างเดียว และ restore ใน PostgreSQL tmpfs แยก ตรวจจำนวนแถวและ content digest หลังตั้ง timezone UTC ตรงกันทุก 31 ตารางรวม migration history; ผ่าน restore ทั้ง ARM64 และข้ามสถาปัตยกรรม ARM64 → AMD64
- [x] ตรวจข้อมูลเดิมก่อนและหลัง upgrade ด้วย digest ตรงกันครบ 23 ตารางธุรกิจเดิม
- [x] ทดสอบโอน Farm → POS 2 kg / 30 บาท ตัดต้นทุนและป้องกันโอนซ้ำ จัดการต้นทุน Farm หลังโอน ผลิตคุกกี้ 8 ชิ้น / 20 บาท บรรจุกล่อง 17 บาท ขาย/void, CSV ทั้งสองแอป และ PWA ผ่าน HTTPS local บน ARM64 และ AMD64 ด้วย Owner/Member และ runtime roles จริง
- [x] Worker สรุปรายวันผ่าน mock ใน production container ทั้ง ARM64/AMD64 ใช้ runtime roles แยก ทดสอบสอง worker ส่งได้ครั้งเดียว ไม่มีการส่ง Discord จริง
- [x] ปรับ grant-runtime ให้ revoke PUBLIC EXECUTE ของฟังก์ชันข้าม schema หลัง pg_restore --no-privileges; ทดสอบกำหนดสิทธิ์บนฐาน restore จริงและยืนยัน role backup อ่านได้ทั้ง 31 ตาราง ไม่มีสิทธิ์เขียน/ล็อกรอบ
- [x] Login/API สองบัญชี Owner/Member เห็นข้อมูลเดียวกัน แต่ session แยกแอป, anonymous API 401, cross-origin write 403
- [x] Chrome เดสก์ท็อปและ viewport iPhone 13 ผ่าน HTTPS proxy local: secure HttpOnly session cookie, service worker, manifest standalone, cache เฉพาะ static, offline fallback และหน้าไม่ล้น viewport
- [x] ตรวจ dependency และ UI: npm audit 0 vulnerabilities, Next/React/TypeScript/Tailwind/Lucide/Zod/Prisma/Auth.js ใช้งานจริง; UI ใช้ shared components ที่เขียนเอง ยังไม่มี shadcn/ui
- [ ] ทดสอบติดตั้ง PWA และ flow บน iPhone จริงผ่าน HTTPS domain จริง
- [ ] ยืนยันความเข้ากันได้และพื้นที่สำรองบน Mini PC/Xpenology, Cloudflare Tunnel และ access policy ของเครื่องจริงก่อน deploy

### หลัง flow หลักของทั้งสองแอปผ่าน

- [ ] รายงานหรือรูปแบบใบเสร็จเพิ่มเติมตามลำดับความสำคัญของผู้ใช้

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
| `packages/database/src/pos/transfers.ts` | โอนผลผลิตจากรอบปิด ต้นทุนจริง ล็อกรอบและ request ID; สร้างใบรับสินค้า |
| `packages/database/src/pos/bakery.ts` | สูตร รอบผลิต/บรรจุ ตัดวัตถุดิบ รับผลผลิต และต้นทุนจริง |
| `packages/database/tests/bakery.test.ts` | ทดสอบต้นทุน ผลผลิตเสียทั้งหมด บรรจุ rollback และ concurrency |
| `packages/database/tests/transfers.test.ts` | ทดสอบสถานะ โอนซ้ำ ต้นทุนคงเหลือ และการแข่งขันใน PostgreSQL จริง |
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

- Migration ล่าสุดคือ `202612230003_daily_summary` (รวม 7 migrations) ให้เพิ่ม migration ใหม่เมื่อเปลี่ยน schema และปรับ tests/เอกสารที่เกี่ยวข้อง
- Migration มี trigger สำหรับประวัติการขายและสต๊อก ตรวจข้อจำกัดก่อนออกแบบ checkout/void โดยเฉพาะ sales ที่ยอมให้เปลี่ยนสถานะตามกติกาเท่านั้น ต้องสร้างยอดบิลสุดท้ายให้ถูกต้องใน transaction
- `lockStockBalances` ล็อกยอดและสินค้าเรียงตาม ID และรองรับข้อมูลเดิมที่ยังไม่มี balance เมื่อไม่มีประวัติ หลีกเลี่ยงการสลับลำดับ lock กับ inventory/catalog
- ราคาต่อหน่วย decimal(16,6), จำนวน decimal(12,3), มูลค่าและ COGS decimal(24,6), ต้นทุนเฉลี่ย decimal(24,12), เงินในบิล decimal(12,2) ใช้ `StockDecimal` และ ROUND_HALF_UP ตามกติกาที่มีอยู่
- หน้า protected ทุกหน้าเรียก `requireUser()` ก่อนอ่านข้อมูล และ API ใหม่ใช้ `authenticatedJson` ตามตัวอย่างเดิม คำขอเขียนอ่าน actor จาก session และใช้ `Cache-Control: no-store` ตรวจรายการ headers ใน `next.config.ts` เมื่อเพิ่มเส้นทาง
- Farm และ POS เป็นเจ้าของข้อมูลคนละ domain ใช้ขอบเขต API/บริการที่ชัดเจนสำหรับการเชื่อมในอนาคต
- Service Worker เก็บเฉพาะ static assets ที่อนุญาต ข้อมูลส่วนตัว API และ RSC ใช้ network เท่านั้น

## 7. ผลการทดสอบล่าสุดและข้อจำกัด

ผลล่าสุดวันที่ 23 ธันวาคม 2026 หลังทดสอบ Docker production และ backup/restore ของทั้ง 7 migrations

| คำสั่ง/การตรวจสอบ | ผลล่าสุด |
|---|---|
| `npm run typecheck` | ผ่านทั้งสองแอปและ packages |
| `npm run lint` | ผ่าน |
| `npm test` | ผ่าน 69 tests, ข้าม 0 tests เมื่อกำหนด TEST_DATABASE_URL |
| `DOCKER_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npm run build` | production standalone build ทั้งสองแอปผ่าน |
| PostgreSQL จริงพร้อมกัน | ผ่านใบรับสินค้า checkout void, worker, transfer และการแข่งขันระหว่างโอนกับบันทึกต้นทุน, การผลิตพร้อมกันและใช้วัตถุดิบร่วมกัน, daily summary conditional claim ในฐานทดสอบแยก |
| Docker production และ browser | ARM64 upgrade จาก 4 → 7 migrations และ AMD64 fresh start healthy; Chrome HTTPS local ผ่าน Farm/POS/transfer/bakery/CSV/PWA ทั้งคู่; worker mock ผ่านจริง; backup/restore ตรง 31 ตาราง ทั้ง ARM64 และข้ามไป AMD64; รอตรวจเครื่องจริง |

ไฟล์ backup fixture ล่าสุดอยู่ที่ /private/tmp/kindle-day7/backup/kindle-clover-20261223T073737Z-dgnhOl.dump (ข้อมูลจำลองเท่านั้น) SHA-256 f639c2b78f0f53115ff76ad2ce9d7917f5bb201899a21875c9d8b00c6482d943 ชุดทดสอบ Docker kindle-clover-day7 และ kindle-clover-validation-amd64 หยุดแล้ว เก็บ volume และ archive ไว้สำหรับการตรวจสอบ ส่วน development แยกจากชุดทดสอบ

งานถัดไปคือตรวจ Docker/Compose/พื้นที่จัดเก็บบน Mini PC/Xpenology จริง ตั้งค่า HTTPS domain และ Cloudflare Tunnel ตามคู่มือ เปิดใช้งานด้วยค่าจริงของผู้ดูแล ตรวจ iPhone จริงและ webhook จริง ก่อนใช้งานจริง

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


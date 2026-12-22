# Kindle Clover — Farm & POS MVP
ข้อกำหนดและแผนพัฒนาสำหรับ OpenCode / Codex / Freebuff
ฉบับพัฒนาสองแอปพร้อมกัน

## 1. คำสั่งเริ่มงานสำหรับ Coding Agent

ตรวจหัวข้อเอกสารนี้และ repository รวมถึง AGENTS.md ก่อนแก้ไข สำหรับ Local Model ที่ Context จำกัด ให้อ่านส่วน 1–4, 8, 10–11 ก่อนเริ่ม Foundation แล้วอ่านเฉพาะส่วน 5 หรือ 6 และ test ที่เกี่ยวข้องเมื่อทำงานแต่ละโมดูล ไม่จำเป็นต้องส่งทั้งเอกสารซ้ำในทุกคำขอ อธิบายแผนและผลเป็นภาษาไทย แบ่งงานเป็นชิ้นเล็กตามโมดูล ให้ณัฐตรวจ diff ได้ หากมีงานเดิมให้รักษาไว้ หาก repo ว่างให้สร้าง monorepo ตามโครงสร้างที่เสนอ ใช้ TypeScript strict mode และทดสอบทุกส่วน ห้าม commit secret หรือ deploy เครื่องจริงโดยอัตโนมัติ ห้ามใส่ข้อมูลจริงใน seed หรือ log

เริ่ม Foundation ร่วมกันครั้งเดียว จากนั้นพัฒนา Farm และ POS เป็นสองสายงานที่ทำสลับกันได้ ไม่ต้องรอให้ Farm เสร็จก่อนเริ่ม POS แต่ต้องทำ dependency ที่เกี่ยวข้องให้พร้อม ก่อนเขียน migration ให้ตรวจแบบข้อมูลและข้อจำกัดของฐานข้อมูลด้านล่าง หากปรับชื่อหรือโครงสร้างตารางให้ปรับเอกสารและ tests ให้ตรงกัน รายงานสิ่งที่เสร็จจริง สิ่งที่รอ และผลคำสั่งทดสอบ

## 2. เป้าหมายและขอบเขต

- กิจการเดียวคือบ้านสวน Kindle Clover ใช้งานสองคน (ณัฐและแฟน) มีบัญชีแยกกันและเข้าถึงข้อมูลกิจการร่วมกัน
- Farm PWA โฟกัสการปลูกลงดินและไฮโดรโปนิกส์ ตั้งแต่เพาะจนถึงเก็บเกี่ยว ติดตามต้นทุน งาน และผลผลิต
- POS PWA โฟกัสขายสินค้าและจัดการคลังสินค้า รายรับรายจ่าย กำไร และรายงาน รองรับผักสด คุกกี้ เบเกอรี่ และสินค้าทั่วไป
- คำนวณต้นทุนวัสดุ น้ำ ไฟ และขนส่ง ค่าแรงและค่าเสื่อมยังไม่รวม
- POS ต้องทำงานได้เองตั้งแต่วันแรกโดยมีรับสินค้าและต้นทุนด้วยมือ
- Farm และ POS มีไอคอน PWA แยกกัน ใช้งานบน iPhone และคอมพิวเตอร์ แจ้งเตือนผ่าน Discord
- ไม่รวมระบบกุ้งฝอยในทั้งสองแอป ระบบกุ้งเป็นโปรเจกต์อื่นในอนาคต
- ยังไม่ทำ Farm IoT, Offline POS / Offline Sync, ระบบคลังวัสดุเกษตรละเอียด, ระบบบัญชีเต็มรูปแบบ หรือการตรวจรับเงินจากธนาคารอัตโนมัติ
- เป้าหมายภายใน 7 วันคือ MVP ที่ทดสอบ flow หลักได้ ระยะเวลาเป็นเป้าหมายเชิงแผน ไม่ใช่การรับประกันว่า features ทั้งหมดจะพร้อมใช้งานจริงในสัปดาห์แรก

## 3. Architecture และ Technology Stack

เลือก Monorepo + Modular Monolith แยกสอง Next.js apps ใช้ PostgreSQL instance ร่วมกัน แต่แยก schema shared, farm, pos มี data access และ business logic ของแต่ละ domain แยกชัดเจน ใช้ migration ที่มีเจ้าของเดียว แยกการ build/deploy ของแต่ละ app ได้ รักษา API boundary ระหว่าง Farm กับ POS

- Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui, Lucide, Zod
- PostgreSQL + Prisma, Auth.js, Docker Compose
- Responsive PWA มี manifest, icon, standalone, HTTPS และ service worker สำหรับ static assets เท่านั้นใน MVP ห้าม cache ข้อมูลส่วนตัวหรือ API response ที่ต้องยืนยันตัวตน
- Internal job worker สำหรับ Discord และงานตามเวลา ใช้ durable database records; ไม่ต้องเพิ่ม Redis
- Test runner สำหรับ logic และ integration test กับ PostgreSQL แยกจากข้อมูลจริง
- UI ภาษาไทย ใช้สกุล THB, timezone Asia/Bangkok, วันที่แสดงภาษาไทยแต่เก็บตามมาตรฐาน

```text
kindle-clover/
  apps/
    farm/
    pos/
  packages/
    database/
    auth/
    ui/
    notifications/
    shared/
    validation/
  docker/
  compose.yaml
  .env.example
  README.md
```

ใช้บัญชีผู้ใช้ร่วมกัน แต่ให้ทั้งสองแอปตรวจ session/authorization ของตัวเองฝั่ง server ไม่เปิด public sign-up ใช้ cookies แบบปลอดภัยและแยกตาม application เว้นแต่มีการออกแบบ SSO และทดสอบไว้โดยเฉพาะ ให้เพิกถอนสิทธิ์บัญชีที่ปิดแล้วได้

## 4. UX และเมนู

Farm: หน้าหลัก / รอบปลูก / งาน / เก็บเกี่ยว / เพิ่มเติม
POS: หน้าหลัก / ขาย / สินค้า / ประวัติ / เพิ่มเติม
Farm dashboard แสดงงานวันนี้ รอบใกล้เก็บเกี่ยว ผลผลิตและต้นทุน
POS dashboard แสดงยอดขายสุทธิ ต้นทุนสินค้าที่ขาย กำไรขั้นต้น รายจ่าย และสินค้าใกล้หมด
หน้าขาย POS ใช้ปุ่มใหญ่ เลือกหมวดหมู่ ค้นสินค้า เพิ่มหรือลดจำนวน ระบุจำนวนตามน้ำหนักหรือหน่วยขาย คำนวณส่วนลด/เงินทอน และยืนยันรับชำระ แตะใช้งานได้สะดวกบน iPhone

## 5. Farm MVP

### ฟังก์ชัน

1. ฐานข้อมูลชนิดผัก สายพันธุ์ และจำนวนวันจนเก็บเกี่ยว
2. พื้นที่ปลูก แปลงดิน และรางไฮโดรโปนิกส์
3. รอบปลูก กำหนดวันเพาะ วันย้ายปลูก คำนวณอายุ วันเก็บเกี่ยวที่ปรับได้ และปิดรอบ
4. บันทึกกิจกรรม รดน้ำ ใส่ปุ๋ย ปุ๋ย A/B, pH และ EC พร้อมหน่วย
5. ต้นทุนวัสดุ น้ำ ไฟ ขนส่ง รายรอบ
6. เก็บผลผลิตได้หลายครั้ง บันทึกน้ำหนักใช้ได้และเสียหาย
7. ปฏิทิน งานประจำวัน ผู้รับผิดชอบ แจ้งเตือน Discord
8. รายงานผลผลิต ต้นทุนสะสมและต้นทุนต่อกิโลกรัม

### แบบข้อมูล Farm

ทุกตารางมี UUID PK และ created_at timestamptz อ้างอิง FK โดยเก็บข้อมูลประวัติและไม่ลบข้อมูลต้นทางที่ยังใช้งานอยู่ รายการกิจกรรม ต้นทุน ผลผลิต มี created_by_id และ request_id UUID unique เพื่อป้องกันส่งคำขอซ้ำ แสดง ? เป็น optional ส่วน shared.users ใช้บัญชีเดียวกับ POS

| ตาราง | ฟิลด์หลัก | เงื่อนไข |
|---|---|---|
| shared.users | email, display_name, password_hash?, active, role, session_version | email ไม่ซ้ำ normalise lower-case ใช้ร่วมกับ Auth.js; password_hash เก็บเฉพาะ hash ของ Credentials; session_version เปลี่ยนเมื่อรหัสผ่านหรือสถานะ active เปลี่ยน |
| shared.login_attempts | bucket_key, window_started_at, attempts | unique bucket_key; จำกัดการลองเข้าสู่ระบบร่วมกันทั้งสองแอป |
| farm.varieties | crop_name, variety_name, harvest_days | ชื่อพืชกับสายพันธุ์ร่วมกันไม่ซ้ำ จำนวนวันเป็นบวก |
| farm.plots | code, method, active | code ไม่ซ้ำ SOIL/HYDRO |
| farm.cycles | variety_id, plot_id, planned_on, sown_on?, transplanted_on?, harvest_days, expected_harvest_on?, expected_harvest_manual, closed_on?, request_id?, request_hash? | snapshot harvest_days; รองรับแก้กำหนดเก็บเกี่ยวและป้องกันการสร้างรอบซ้ำ; request_id กับ request_hash เป็น optional สำหรับข้อมูลเดิม |
| farm.activities | cycle_id, on_date, kind, note?, ph?, ec_ms_cm?, fertilizer_note? | pH 0–14, EC ≥ 0, บันทึกปุ๋ย A/B |
| farm.costs | cycle_id, on_date, category, amount_thb, note? | MATERIAL/WATER/ELECTRICITY/TRANSPORT; decimal(12,2) > 0 |
| farm.harvests | cycle_id, on_date, usable_kg, lost_kg | decimal(12,3) ≥ 0 และผลรวม > 0; เก็บหลายครั้งได้ |
| farm.tasks | cycle_id?, title, assignee_id?, due_at, done_at? | ทำดัชนีงานค้าง |
| farm.notifications | task_id, due_at, channel, state, claimed_at?, sent_at?, message_id? | unique(task_id,due_at,channel) |

### กติกา

- พื้นที่ปลูกที่มีประวัติรอบปลูกแล้วเปลี่ยนวิธีปลูกไม่ได้ เพื่อรักษาข้อมูลประวัติ; ปิดใช้งานพื้นที่เพื่อไม่ให้สร้างรอบใหม่
- วันเพาะและเก็บเกี่ยวเป็น DATE วันตามประเทศไทย อายุเริ่ม 0 วันเมื่อเพาะจริง วันย้ายปลูกไม่เปลี่ยนวันเริ่มคิดอายุ
- วันย้ายปลูก วันเก็บ และวันปิดรอบเรียงตามเวลา ห้ามเพิ่มผลผลิตในรอบปิดแล้วโดยไม่มีกระบวนการแก้ไขที่ตรวจสอบได้
- คำนวณกำหนดเก็บเกี่ยวจากวันเพาะจริง หรือจากวันวางแผนเมื่อยังไม่เพาะ ด้วย harvest_days snapshot กำหนดเองได้ด้วย expected_harvest_manual; แก้สายพันธุ์หรือพื้นที่ของแผนได้เมื่อยังไม่เพาะและไม่มีข้อมูลประวัติ การสร้างรอบใช้ request_id เพื่อให้ retry ได้โดยไม่เพิ่มรอบซ้ำ
- อนุญาตต้นทุนเตรียมแปลงก่อนเพาะ รวมต้นทุนและผลผลิตแยกตาม cycle_id ก่อนรวมรายงาน
- ต้นทุนสะสมต่อ kg = ต้นทุนรวม ÷ น้ำหนักใช้ได้ทั้งหมด แสดงเป็นชั่วคราวก่อนปิดรอบ และไม่หารศูนย์
- transaction ล็อกรอบปลูกเมื่อเพิ่มผลผลิต/ปิดรอบ ป้องกันส่งซ้ำด้วย request_id; ข้อมูลต่างกันแต่ใช้ ID เดิมให้แจ้ง conflict
- worker ส่ง Discord จาก server เท่านั้น โดย claim ข้อความอย่างมีเงื่อนไข ตรวจสถานะงานล่าสุดก่อนส่ง ถ้าผลส่งไม่แน่ชัดเก็บ UNKNOWN เพื่อให้ตรวจสอบ ไม่ส่งซ้ำอัตโนมัติจนเกิดข้อความซ้ำ

## 6. POS MVP

### ฟังก์ชัน

1. Dashboard และสรุปยอดขายตามวัน/เดือนและหมวดหมู่
2. Products & Categories สินค้า SKU ราคา หน่วยฐาน (ชิ้น กล่อง แพ็ก กิโลกรัม) รูปสินค้าเป็น optional สถานะขาย และจุดแจ้งเตือนสต๊อก
3. Inventory รับสินค้าเข้าด้วยจำนวนและต้นทุน ตัดสต๊อกขาย ปรับยอด ของเสีย ประวัติ และตรวจคงเหลือ
4. POS ตะกร้า ส่วนลด เงินสด เงินโอน/PromptPay แบบผู้ขายยืนยันเอง เงินทอน รองรับขายตามน้ำหนัก
5. Sales History บิล ใบเสร็จดิจิทัล ยกเลิก/คืนสินค้าโดยเก็บประวัติ ออกใบเสร็จที่สะท้อนสถานะจริง
6. Purchase/stock receipts รับสินค้าเองหรือซื้อมาขายไป ระบุแหล่งที่มาและค่าใช้จ่ายที่จัดสรรเข้า stock cost
7. รายรับอื่น รายจ่ายอื่น และค่าใช้จ่ายแยกหมวด
8. Sales Channels เช่น หน้าร้าน ออนไลน์ Thaimart ตั้งค่าธรรมเนียม/คอมมิชชันได้ตามช่องทาง บันทึกค่าใช้จ่ายจริงต่อบิล ไม่อ้างอัตราของแพลตฟอร์มโดยไม่มีข้อมูล
9. Reports รายรับ รายจ่าย ยอดขายสุทธิ ต้นทุนสินค้าที่ขาย กำไรขั้นต้น กำไรหลังหักค่าใช้จ่ายที่บันทึก และส่งออก CSV เป็นลำดับถัดไป
10. Discord แจ้งเตือนสินค้าใกล้หมดและสรุปประจำวัน ส่งหลัง commit ธุรกรรม

### แบบข้อมูล POS

UUID PK, created_at timestamptz; เงินใช้ decimal คำนวณด้วย Decimal ไม่ใช้ JavaScript float; จำนวนใช้ decimal(12,3) ราคาขายต่อหน่วยและต้นทุนเฉลี่ยเก็บความละเอียดสูง แล้วปัดยอดเงินบาทตอนคำนวณบิลตามกติกาคงที่ ทุกการเปลี่ยนสต๊อก บิล และรายรับรายจ่ายบันทึกผู้ทำรายการ ห้ามลบ paid sales และ stock history

| ตาราง | ฟิลด์หลัก | เงื่อนไข |
|---|---|---|
| pos.categories | name, active | ชื่อไม่ซ้ำ |
| pos.products | sku, name, category_id, base_unit, price_thb, min_stock, image_url?, active | SKU ไม่ซ้ำ ราคา ≥ 0 หน่วยขายเป็นฐาน |
| pos.stock_balances | product_id, quantity, avg_unit_cost, inventory_value | unique product_id, จำนวนและมูลค่าไม่ติดลบ |
| pos.stock_movements | product_id, type, quantity_delta, value_delta, source_type, source_id, source_line, request_id, created_by_id | immutability, unique source/line; รับเข้าเป็นบวก ขายและเสียเป็นลบ |
| pos.receipts | receipt_no, received_at, source, reference?, request_id, request_hash, created_by_id | source PURCHASE/SELF_PRODUCED/FARM_TRANSFER/ADJUSTMENT |
| pos.receipt_items | receipt_id, product_id, line_no, product_name_snapshot, sku_snapshot, unit_snapshot, quantity, unit_cost, allocated_cost | จำนวน > 0 ต้นทุน ≥ 0; unique(receipt_id,line_no); เก็บ snapshot และประวัติใบรับสินค้า |
| pos.sales_channels | name, fee_type?, fee_rate?, active | ค่าเริ่มต้นแก้ได้ ไม่เปลี่ยนประวัติบิล |
| pos.sales | bill_no, sold_at, status, channel_id, subtotal, discount, total, fee, cogs, request_id, request_hash, created_by_id | bill_no unique, request_id unique, PAID/VOIDED; เก็บยอด snapshot |
| pos.sale_items | sale_id, product_id, product_name_snapshot, sku_snapshot, unit_snapshot, quantity, unit_price, line_discount, line_total, cogs | เก็บ snapshot ราคา/ต้นทุนและชื่อสินค้าตอนขาย |
| pos.payments | sale_id, method, amount, tendered_amount?, change_amount?, reference? | CASH/TRANSFER; MVP รับชำระเต็มบิลด้วยวิธีเดียว |
| pos.voids | sale_id, reason, voided_at, created_by_id, request_id | unique sale_id; MVP ยกเลิกทั้งบิลพร้อมคืนสต๊อก/บันทึกคืนเงิน หากของเสียให้ลง adjustment ตามจริง |
| pos.income_expense | direction, category, amount, on_date, source_type?, source_id?, note?, created_by_id, request_id | INCOME/EXPENSE, amount > 0, รายการที่โยงบิลหรือรับเข้าต้องป้องกันนับซ้ำ |
| pos.notification_outbox | kind, deduplication_key, payload, state, claimed_at?, sent_at?, message_id? | unique deduplication_key; PENDING/SENDING/SENT/FAILED/UNKNOWN |

Database Foundation ใช้ decimal(16,6) สำหรับราคาต่อหน่วย, decimal(24,12) สำหรับต้นทุนเฉลี่ย, decimal(24,6) สำหรับมูลค่าสต๊อกและ COGS และ decimal(12,2) สำหรับยอดเงินบาทในบิล ใช้ source_line ร่วมกับ source_type และ source_id เพื่อระบุ stock movement แต่ละบรรทัด

แผน schema นี้เป็นแบบเริ่มต้น เพิ่ม constraints, indexes, FK และ audit events ตามความจำเป็น คำนวณตัวเลขสำคัญที่ server ไม่เชื่อยอดหรือราคาใน client ปัดเศษเงินให้ยอดรายการรวมตรงยอดบิล และกำหนดหลักจัดสรรส่วนลดอย่างเดียวกันทุกครั้ง

### กติกาธุรกรรม POS

- สินค้าที่เปิดขายต้องอยู่ในหมวดหมู่ที่เปิดใช้งาน ปิดหมวดหมู่ได้หลังย้ายหรือปิดขายสินค้าทั้งหมดในหมวดหมู่นั้น
- สร้าง SKU พร้อม stock balance ศูนย์ใน transaction เดียว เปลี่ยนหน่วยฐานได้เมื่อไม่มีสต๊อกและไม่มีประวัติรับเข้า ขาย หรือ stock movement
- รับสินค้าจากการซื้อหรือผลิตเองเข้าคลังพร้อมต้นทุนต่อหน่วย ณ วันที่รับเข้า
- ต้นทุนใช้ weighted-average cost แบบต่อสินค้า ใช้มูลค่าคงเหลือ ÷ ปริมาณคงเหลือ และตัดมูลค่า stock ตามต้นทุนเฉลี่ยก่อนขาย เมื่อตัดสินค้าจนหมดให้มูลค่าคงเหลือเป็นศูนย์
- คำนวณมูลค่ารับเข้าแต่ละรายการ = จำนวน × ต้นทุนต่อหน่วย + ต้นทุนที่จัดสรรเข้ารายการ เช่น ค่าขนส่ง; รับเข้า 10 ชิ้น @ 6 บาท = 60 บาท ปัดมูลค่าเข้าเป็นทศนิยม 6 ตำแหน่งแบบ ROUND_HALF_UP และเฉลี่ยต้นทุนต่อหน่วย 12 ตำแหน่งจากมูลค่ารวม ÷ จำนวนรวม
- การรับสินค้าใน MVP ใช้ PURCHASE/SELF_PRODUCED เลือก SKU ที่มีอยู่และตรวจหน่วยฐานล่าสุด; สถานะปิดขายไม่ห้ามรับสินค้าเข้า ล็อกยอดคงเหลือและสินค้าเรียงตาม product_id บันทึก header, items, movements และ balances ใน transaction เดียว เก็บ request_hash สำหรับคืนใบเดิมเมื่อ retry และตอบ 409 หากข้อมูลต่างกัน
- Checkout transaction ล็อก stock_balances ตามลำดับ product_id ตรวจว่ามีสินค้าเพียงพอ ตรวจราคาและส่วนลด คำนวณยอดชำระ snapshot ต้นทุนตอนขาย บันทึกบิลและรายการชำระ ตัดสต๊อกและสร้าง outbox; commit ทั้งหมดหรือ rollback ทั้งหมด
- request_id เดิมกับข้อมูลเดิมต้องคืนบิลเดิม หากต่างกันให้ตอบ 409; ไม่สร้างบิลหรือการตัดสต๊อกซ้ำ แม้ผู้ใช้สองคนแข่งขันกัน
- จัดการยกเลิกแบบ whole-bill void ผ่าน transaction คืนสต๊อกด้วยต้นทุนที่บันทึกในบิลเดิม บันทึกเหตุผลและผู้ยกเลิก ห้าม void ซ้ำ ห้ามลบหลักฐาน และให้ผู้ขายยืนยันการคืนเงินจริง
- MVP ใช้หน่วยฐานเดียวต่อ SKU เช่น กล่องคุกกี้ กับคุกกี้ชิ้นอาจแยก SKU ระยะแรก หากแยก SKU ต้องรับเข้า/เปลี่ยนหน่วยโดยตัด stock ต้นทางเพื่อไม่ให้นับสินค้าซ้ำ; ตัวคูณหน่วยขายและบรรจุกล่องอัตโนมัติเป็นงานต่อยอด
- เงินทอน = เงินสดรับ - ยอดสุทธิ ต้องไม่ติดลบ; โอนเงินต้องยืนยันเอง ไม่มี bank API
- รายงานยอดขายสุทธิหัก void ตามข้อมูลรายการจริง ช่วงวันที่อิง Asia/Bangkok ระบุช่วงเวลาและวิธีจัดการคืนเงินข้ามวันให้ชัด
- กำไรขั้นต้น = ยอดขายสุทธิ - COGS; กำไรจากรายการที่บันทึก = กำไรขั้นต้น - ค่าธรรมเนียม - รายจ่ายอื่น + รายรับอื่น
- ค่าใช้จ่ายที่รวมเป็นต้นทุน stock แล้วให้เห็นในรายงานเงินสดตามจริงได้ แต่ไม่หักซ้ำในรายงานกำไร ค่าใช้จ่าย farm ที่จัดสรรเข้าผลผลิตไม่หักซ้ำเมื่อ Farm โอนเข้าคลัง POS
- รายงานนี้ใช้บริหารภายใน ไม่ใช่รายงานบัญชี/ภาษีครบถ้วน
- Discord ส่งล้มเหลวไม่ทำให้ checkout หรือรับสินค้า rollback และมี dedupe/retry ที่ปลอดภัย

### Bakery และการตั้งราคาขาย (ต่อยอดหลัง POS หลัก)

รองรับเบเกอรี่เป็นสินค้าพร้อมขายทันทีด้วยต้นทุนที่กรอกเอง เมื่อ flow หลักนิ่งค่อยเพิ่มสูตร วัตถุดิบ ปริมาณต่อสูตร ต้นทุนวัสดุ น้ำ ไฟ ขนส่ง บรรจุภัณฑ์ รอบผลิต จำนวนชิ้นดี/เสีย และต้นทุนต่อชิ้น/กล่อง ตัดวัตถุดิบและรับสินค้าสำเร็จรูปเมื่อเพิ่มระบบผลิตจริง

ตัวอย่างคุกกี้ต้นทุน 6 บาทต่อชิ้น ราคาขาย 15 บาท กำไรขั้นต้น 9 บาท; กล่อง 5 ชิ้นขาย 69 บาท หากต้นทุนรวมกล่องเท่ากับ 30 บาท กำไรขั้นต้น 39 บาท ก่อนค่าธรรมเนียมและรายจ่ายอื่น ราคาขายจริงต้องคำนวณจากต้นทุนและค่าธรรมเนียมที่กรอกเอง

## 7. เชื่อม Farm → POS หลัง flow หลักของทั้งคู่ผ่าน

เริ่มพัฒนาทั้งสองแอปพร้อมกัน แต่การส่งข้อมูลข้ามแอปให้ทำหลังรับเข้า POS และเก็บเกี่ยว Farm ทำงานได้ด้วยตัวเอง

- Farm เป็นเจ้าของข้อมูลการปลูกและเก็บเกี่ยว POS เป็นเจ้าของ SKU และ stock
- ใช้คำสั่งส่งผลผลิตแบบ explicit transfer เลือก harvest/cycle, product/SKU, quantity_kg, cost_per_kg และบันทึกต้นทาง
- MVP ของการเชื่อมให้ส่งผลผลิตจากรอบที่ปิดแล้วเพื่อให้ต้นทุนสุดท้ายชัดเจน การขายระหว่างยังไม่ปิดรอบทำได้ผ่านรับเข้าเองใน POS และปรับต้นทุนตามขั้นตอนที่ตกลงก่อนทำ automation
- บันทึก transfer_id แบบ unique ที่ POS ทำให้ receipt เดิมไม่ถูกสร้างซ้ำ กำหนดปริมาณที่โอนได้ไม่เกินผลผลิตใช้ได้และยอดที่โอนแล้ว ใช้ transaction และ lock เมื่อจัดสรรผลผลิต สถานะแบบ PENDING/COMPLETED/FAILED ตรวจสอบย้อนหลังได้
- ห้ามใช้การดึงข้อมูลซ้ำแล้วสร้าง stock movement ใหม่ทุกครั้ง ห้ามนับค่าใช้จ่ายการโอนเป็นการซื้อจากภายนอก

## 8. Roadmap ทำสองแอปไปพร้อมกัน

| วัน | งานร่วม | Farm | POS |
|---|---|---|---|
| 1 | Monorepo, DB/migrations, env, Docker, Auth foundation | วาง schema และ test fixture | วาง schema และ test fixture |
| 2 | Login, UI shell, PWA ทั้งคู่ | ชนิดผัก พื้นที่ปลูก | หมวดสินค้า SKU ราคา |
| 3 | ทดสอบ API access | รอบปลูก วันเพาะ/ย้ายปลูก | รับสินค้า คงเหลือ ต้นทุนเฉลี่ย |
| 4 | Validation/error handling | กิจกรรม ต้นทุน pH/EC | ตะกร้าขาย checkout transaction |
| 5 | Audit และ Discord outbox | เก็บเกี่ยวหลายครั้ง งาน | รับเงิน บิล ประวัติ void |
| 6 | Dashboard และรายงาน | ต้นทุนต่อ kg งานวันนี้ | ยอดขาย/COGS กำไร รายจ่าย แจ้งเตือน stock |
| 7 | Integration tests, backup/restore, build, deploy guide | ทดสอบ flow ตั้งแต่เพาะจนปิด | ทดสอบรับเข้า ขายซ้อน ยกเลิกบิล |

งบเวลา 7 วันมีความเสี่ยงหากพัฒนาคนเดียว ให้รักษา Auth, constraints, transaction, tests และ backup เป็นงานหลัก ลด chart, รูปสินค้า, ส่วนลดหลายแบบ, เอกสารใบเสร็จสวยงาม, Discord summary และรายงาน CSV ไปหลัง MVP หากจำเป็น การเชื่อม Farm → POS และ Bakery Recipe & Costing ทำหลัง flow หลักของทั้งคู่ผ่าน แล้วค่อย IoT Farm

## 9. Acceptance tests

### Foundation
- ผู้ใช้สองบัญชีเห็นข้อมูลกิจการเดียวกัน ผู้ไม่ล็อกอินเข้า API/UI ที่ป้องกันไม่ได้ บัญชี inactive ถูกปฏิเสธ
- Session และ API server ตรวจสิทธิ์ทุกคำขอที่อ่านหรือแก้ข้อมูล ปฏิเสธ input ที่ผิด และไม่เปิดเผย secret
- PWA ติดตั้งได้บน HTTPS และไม่เก็บข้อมูลธุรกิจส่วนตัวใน cache เมื่อ offline แสดงข้อผิดพลาดชัดเจน
- ผ่าน migration ฐานเปล่า, typecheck, lint, build, tests และ backup/restore ในฐานแยก

### Farm
- เพาะ 21 ธ.ค. 2026 อายุเก็บ 25 วัน กำหนด 15 ม.ค. 2027 ย้ายปลูกแล้วอายุไม่เริ่มใหม่
- ต้นทุน 20 + 30 + 15 + 10 = 75 บาท เก็บได้ 2 kg (เสีย 0.5 kg) และอีก 3 kg ต้นทุนสะสม/kg = 15 บาท เมื่อไม่มีผลผลิตคืน NULL
- request_id เดิมไม่เพิ่มผลผลิตซ้ำ เพิ่มคนละ ID ในวันเดียวกันได้; เพิ่มหลังปิดรอบไม่ได้
- Discord worker 2 ตัวไม่ส่งงานเดียวกันซ้ำ และสถานะ UNKNOWN เมื่อไม่ทราบผลการส่ง

### POS
- รับ 10 ชิ้น @ 6 บาท แล้ว 10 ชิ้น @ 8 บาท คงเหลือ 20, มูลค่า 140, เฉลี่ย 7 ต่อชิ้น
- ขาย 5 ชิ้น @ 15 บาท ลด 5 บาท ยอดสุทธิ 70 บาท COGS 35 บาท กำไรขั้นต้น 35 บาท รับสด 100 ทอน 30 คงเหลือ 15 ชิ้น มูลค่า 105 บาท
- ส่ง checkout request_id เดิมซ้ำต้องได้บิลเดิม ยอดสต๊อกไม่เปลี่ยนอีก
- ถ้ามีสินค้าเหลือ 1 ชิ้นและผู้ใช้ 2 คนขายพร้อมกัน ต้องสำเร็จได้เพียง 1 บิล
- ยกเลิกทั้งบิลตัวอย่างคืนสต๊อก 5 ชิ้นและต้นทุนเดิม 35 บาท เหลือ 20 ชิ้น มูลค่า 140 บาท ยกเลิกซ้ำไม่ได้
- ช่องทางสมมติคิดค่าธรรมเนียม 10% ของยอดสุทธิ 70 = 7 บาท กำไรหลังค่าธรรมเนียม 28 บาท ก่อนรายการอื่น
- แสดงยอดขาย/ต้นทุน/รายจ่ายโดยไม่หักต้นทุนจัดซื้อซ้ำ หากมีข้อผิดพลาด DB ต้องย้อนคืนธุรกรรมทั้งหมด
- Discord ล่มไม่ทำให้บิลหาย และ notification ไม่แจ้งซ้ำ

### Integration (ระยะถัดไป)
- Farm ปิดรอบต้นทุน 75 บาท ผลผลิตใช้ได้ 5 kg ส่งเข้า POS 2 kg @ 15 บาท มูลค่า 30 บาท ยอดโอนซ้ำด้วย transfer_id เดิมไม่เพิ่ม stock
- ห้ามโอนเกินยอดที่เหลือ และไม่มีรายรับหรือรายจ่ายภายนอกเทียมจากการโอน

## 10. Deployment และ Security

Mini PC Intel i5-6500T, RAM 16 GB, HDD 1 TB, Xpenology มี Cloudflare Tunnel container เดิม ใช้ Docker Compose สำหรับ farm-app, pos-app, postgres, worker และ backup ตรวจความเข้ากันได้กับ DSM/Container Manager ก่อน deploy เปิดเฉพาะ app ผ่าน tunnel โดยจำกัดผู้ใช้งาน ทดสอบ HTTPS และ auth ไม่เปิดพอร์ต PostgreSQL ภายนอก ตั้ง DB role ให้สิทธิ์เท่าที่จำเป็น

- แยก development และ production database
- เก็บ Auth secrets, Discord webhook, DB credentials และ Cloudflare token นอก repository ใช้ .env.example เท่านั้น ห้ามส่ง secrets เข้า coding agents
- ตรวจ authorization ที่ server, schema validation, XSS/CSRF/session และป้องกันการเรียก API ซ้ำ
- จำกัดสิทธิ์ AI agent ตรวจ diff และคำสั่ง shell ก่อนทำงาน ใช้ข้อมูลจำลองใน dev
- สำรอง PostgreSQL และไฟล์ upload ออกนอก HDD ลูกหลัก ทดลอง restore และมีขั้นตอน rollback ก่อน migration
- ทดสอบบน iPhone และคอมพิวเตอร์ก่อนใช้งานจริง

## 11. Definition of Done

ส่งมอบสอง PWA ที่เข้าระบบได้และทำ flow หลักจบด้วยข้อมูลจำลอง พร้อม README สำหรับ dev และ deployment, .env.example, migrations, seed, tests, รูปแบบ backup/restore และรายการงานที่ยังเลื่อนอยู่ ระบุผลทดสอบจริงและอย่าอ้างว่าพร้อม production หากยังไม่ผ่าน security, backup, restore และ acceptance tests

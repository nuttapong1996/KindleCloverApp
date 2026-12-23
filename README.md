# Kindle Clover

Monorepo ของ Farm และ POS ตาม [Specification](Kindle-Clover-MVP.md)

## เริ่มพัฒนา

ต้องการ Node.js 22.13 ขึ้นไป และ npm

```sh
npm install
npm run db:generate
npm run dev:farm
npm run dev:pos
```

เปิด Farm ที่ http://localhost:3000 และ POS ที่ http://localhost:3001

## ฐานข้อมูลสำหรับพัฒนา

ใช้ PostgreSQL 17 ผ่าน Docker Compose และ Prisma 7 เป็นเจ้าของ migration เดียวสำหรับ `shared`, `farm`, `pos`

1. คัดลอก `.env.example` เป็น `.env` แล้วแก้ `POSTGRES_PASSWORD` และ `DATABASE_URL` ให้ตรงกัน
2. รันคำสั่งต่อไปนี้จาก root ของ monorepo

```sh
docker compose up -d postgres
npm run db:validate
npm run db:generate
npm run db:migrate
```

สำหรับฐานข้อมูลพัฒนาเท่านั้น สามารถตั้ง `DEMO_SEED=true` ใน `.env` แล้วรัน `npm run db:seed` เพื่อเพิ่มชนิดผัก แปลงปลูก หมวดหมู่สินค้า SKU และช่องทางขายจำลอง รวมถึงบัญชีจำลองสองบัญชีที่ยังไม่เปิดใช้งานและไม่มีรหัสผ่าน คำสั่ง seed รันซ้ำได้โดยไม่สร้างข้อมูลเดิมซ้ำ

Migration SQL มี CHECK constraints และ triggers เพิ่มเติมสำหรับลำดับวันเพาะ/เก็บเกี่ยว การปิดรอบ สต๊อกและประวัติการขาย เก็บไฟล์ migration ที่มีอยู่ไว้เมื่อสร้าง migration ถัดไป กฎข้ามหลายรายการ เช่น การคำนวณต้นทุน การตัดสต๊อก การยืนยันการชำระ และการคืนสต๊อก จะอยู่ใน transaction ของโมดูลธุรกิจแต่ละตัว

## Authentication

Farm และ POS ใช้บัญชีจาก `shared.users` ร่วมกัน โดยมี JWT session, secret และ cookie แยกแต่ละแอป อายุ session สูงสุด 8 ชั่วโมง ตรวจบัญชีที่ active และ version ของ session ทุกครั้งที่เรียก `auth()` เมื่อเปลี่ยนรหัสผ่านหรือสถานะ active ฐานข้อมูลจะเพิ่ม version และยกเลิก session เดิมทั้งสองแอป

สร้าง secret สองค่าแยกกันในเครื่อง (`openssl rand -hex 32`) แล้วใส่ใน `FARM_AUTH_SECRET` และ `POS_AUTH_SECRET` ใน `.env` กำหนด `FARM_AUTH_URL` และ `POS_AUTH_URL` เป็น origin ของแต่ละแอป สำหรับใช้งานผ่าน tunnel ต้องเป็น HTTPS เพื่อใช้ Secure Cookie

ระบบไม่มีหน้าสมัครบัญชี ให้ผู้ดูแลสร้างบัญชีโดยใช้ shell (zsh หรือ bash) จาก root หลังรัน migration แล้ว ข้อมูลบัญชีและรหัสผ่านส่งผ่าน stdin เพื่อไม่ให้ปรากฏใน argument ของคำสั่ง

```sh
read -r account_email
read -r account_name
read -r account_role
read -rs account_password
printf '%s\n%s\n%s\n%s' "$account_email" "$account_name" "$account_role" "$account_password" | npm run auth:provision -- provision
unset account_email account_name account_role account_password
```

กรอกอีเมล ชื่อ บทบาท `OWNER` หรือ `MEMBER` และรหัสผ่านอย่างน้อย 12 ตัวอักษร ตามลำดับ สำหรับบัญชีที่มีอยู่และต้องการเปลี่ยนรหัสผ่านหรือเปิดใช้งาน ให้ใช้ `provision --replace` ในคำสั่งด้านบน โดยจะยกเลิก session เดิม

ปิดบัญชีได้ด้วยคำสั่งต่อไปนี้

```sh
read -r account_email
printf '%s' "$account_email" | npm run auth:provision -- disable
unset account_email
```

ระบบจำกัดการลองเข้าสู่ระบบผ่าน PostgreSQL ร่วมกันได้ 5 ครั้งต่ออีเมลใน 15 นาที และ 30 ครั้งต่อนาทีรวมสองแอป สำหรับหน้า UI ใช้ `requireUser()` และ API ใช้ `getCurrentUser()` จาก auth.ts ของแอปเพื่อปฏิเสธคำขอที่ไม่มี session ที่ยังใช้งานได้

## รายงานและแจ้งเตือน

POS เปิดเมนูคลังสินค้า → ปรับสต๊อก / ของเสีย ระบุเหตุผลทุกครั้ง ยอดลดใช้ต้นทุนเฉลี่ยจากคลัง ยอดเพิ่มระบุต้นทุนเอง รายรับรายจ่ายอื่นใช้เฉพาะรายการที่ยังไม่รวมในบิล ค่าธรรมเนียม หรือ stock cost รายงานช่วงเวลาใช้ Asia/Bangkok และกลับยอดขาย ต้นทุน และค่าธรรมเนียมเดิมในวันที่ void แสดงผลต่างมูลค่าปรับสต๊อกแยกก่อนคำนวณกำไร

Farm แสดงงานค้างและงานวันนี้ รอบใกล้เก็บเกี่ยวภายใน 7 วัน และผลผลิต/ต้นทุนสะสม รายงานเลือกช่วงเวลาได้ ต้นทุนต่อ kg คือค่าใช้จ่ายของช่วงที่เลือกหารผลผลิตใช้ได้ในช่วงเดียวกัน หากต้องการต้นทุนสุดท้ายของรอบให้เลือกทุกช่วงเวลาและดูรอบที่ปิดแล้ว

### โอนผลผลิต Farm → POS

ใน POS เปิดเมนูคลังสินค้า → โอนจากฟาร์ม (`/inventory/transfers`) เลือกรอบปลูกที่ปิดแล้วและ SKU ที่เปิดขายหน่วยกิโลกรัม ระบุน้ำหนักที่ต้องการโอน ระบบแสดงต้นทุนสุดท้ายต่อ kg จาก Farm และยอดผลผลิตใช้ได้ที่ยังไม่ถูกโอน เมื่อบันทึกสำเร็จจะสร้างใบรับประเภท FARM_TRANSFER พร้อมเพิ่มจำนวนและมูลค่าสต๊อกใน transaction เดียว ไม่มีรายการรายรับหรือรายจ่ายภายนอกจากการโอน

ตรวจประวัติและใบรับสินค้าจากหน้าเดียวกัน คำขอที่ค้างสามารถดำเนินการต่อด้วยรหัสเดิม รายการที่ล้มเหลวแสดงเหตุผล หากต้นทุนเปลี่ยนก่อนบันทึกให้ตรวจสอบและส่งคำขอใหม่ เมื่อมีการโอนสำเร็จครั้งแรก ระบบจะล็อกต้นทุนของรอบนั้นเพื่อรักษาต้นทุนที่ส่งเข้า POS (รายการกิจกรรมย้อนหลังยังบันทึกได้ตามกติกาเดิม) API GET/POST `/api/inventory/transfers` ตรวจ session และ origin ของคำขอเขียน

### เบเกอรี่ สูตรต้นทุน และการผลิต

เปิด POS → เพิ่มเติม → เบเกอรี่และการผลิต หรือคลังสินค้า → เบเกอรี่ / ผลิต (`/bakery`)

- สร้าง SKU วัตถุดิบและผลผลิตก่อน วัตถุดิบสามารถปิดขายได้และยังรับเข้าคลัง/เบิกผลิตได้ตามหน่วยฐาน เช่น 250 กรัมใช้ 0.250 kg
- สร้างสูตรต่อครั้ง ระบุผลผลิตมาตรฐาน วัตถุดิบและจำนวน ระบบแสดงต้นทุนวัตถุดิบประมาณการจากคลังและราคาขายปัจจุบัน เมื่อต้องการปรับสูตร ให้สร้างรุ่นใหม่และปิดสูตรเดิม
- เปิดหน้า `/bakery/production` เลือกสูตร จำนวนครั้ง ผลผลิตดีและเสียจริง และต้นทุนเพิ่ม (วัสดุ น้ำ ไฟ ขนส่ง บรรจุภัณฑ์) ระบุเฉพาะต้นทุนที่ยังไม่ได้รวมในวัตถุดิบ หลีกเลี่ยงการบันทึกเป็นรายจ่ายอื่นซ้ำ
- ระบบเบิกวัตถุดิบตามสูตรด้วยต้นทุนเฉลี่ยจากมูลค่าคลังจริงและรับผลผลิตดีด้วยต้นทุนรวมทั้งหมดใน transaction เดียว มูลค่าที่รับเข้าคลังเก็บแบบ Decimal 6 ตำแหน่งโดยตรง จึงไม่สูญเสียมูลค่าจากการปัดต้นทุนต่อหน่วย กรณีเสียทั้งหมดไม่มีสินค้ารับเข้าและรายงานกำไรรับรู้ต้นทุนการผลิตทั้งหมดเป็นผลขาดทุน
- สูตรประเภทแปลงหน่วย / บรรจุ เช่น คุกกี้ 6 ชิ้น + กล่องเปล่า 1 ใบ → คุกกี้ 1 กล่อง บังคับจำนวนดีและเสียรวมตรงผลผลิตมาตรฐาน ตัด SKU ต้นทางและรับ SKU ปลายทางทันที
- ตรวจรายละเอียดรอบผลิต ต้นทุนจริงแต่ละรายการ ผู้บันทึก และประวัติ stock movement จาก `/bakery/production/<id>` คำขอซ้ำด้วย request ID เดิมคืนผลผลิตเดิม ไม่สร้าง movement ซ้ำ

API GET/POST `/api/bakery/recipes`, PUT `/api/bakery/recipes/<id>` สำหรับเปิด/ปิดสูตร, GET/POST `/api/bakery/production`, GET `/api/bakery/production/<id>` ใช้ session และ origin ตามกติกาของ POS

### ส่งออกรายงาน CSV

ทั้ง Farm และ POS เปิดเมนูรายงาน เลือกช่วงวันที่แล้วกด **ส่งออก CSV** ไฟล์ใช้ UTF-8 พร้อม BOM และหัวตารางภาษาไทย รองรับ Excel และการนำเข้าตารางข้อมูล Farm ส่งออกผลผลิตใช้ได้/เสีย ต้นทุนต่อรอบและต้นทุน/kg ตามช่วงที่แสดง หรือทุกช่วงเวลา POS ส่งออกยอดรวมและรายละเอียดจำแนกหมวดสินค้า ช่องทางขาย และหมวดรายรับรายจ่ายตามรายงานเดียวกัน

API GET /api/reports/csv?from=YYYY-MM-DD&to=YYYY-MM-DD ของแต่ละแอปตรวจ session และช่วงวันที่ ปิด cache ของข้อมูลส่วนตัว คง decimal ของยอดเงิน และป้องกันข้อความจากข้อมูลธุรกิจที่อาจถูกตีความเป็นสูตรในสเปรดชีต Farm รองรับ /api/reports/csv โดยไม่มีช่วงวันที่เพื่อส่งออกข้อมูลสะสมตลอดรอบ

Worker ใช้ webhook ฝั่ง server เท่านั้น ตั้งค่า `FARM_DISCORD_WEBHOOK_URL` และ/หรือ `POS_DISCORD_WEBHOOK_URL` ใน .env แล้วรัน

```sh
npm run worker
```

ทดสอบรอบเดียวด้วย `npm run worker -- --once` งานที่ยังค้างและถึงกำหนดจะถูกส่ง ส่วน POS ตรวจยอดคงเหลือล่าสุดก่อนส่ง หากผลส่งไม่ชัดเจนหรือ worker หยุดกลางทาง ให้ตรวจสถานะ UNKNOWN ในฐานข้อมูล ไม่ส่งคำขอเดิมซ้ำอัตโนมัติ รายการที่หมดความจำเป็นหรือ Discord ปฏิเสธจะมีสถานะ FAILED

สรุปประจำวันเป็นตัวเลือกเพิ่มเติม ตั้ง DISCORD_DAILY_SUMMARY_TIME=08:00 (เวลา Asia/Bangkok แบบ HH:mm) ร่วมกับ webhook ของแอปที่ต้องการ Worker จะจัดทำรายงานของวันก่อนหน้าเมื่อถึงเวลาที่ตั้งไว้ Farm สรุปผลผลิต ต้นทุน จำนวนรอบปิด งานเสร็จและงานค้าง ณ สิ้นวัน ส่วน POS ใช้ยอดขายสุทธิ ต้นทุนขาย ค่าธรรมเนียม รายรับรายจ่าย ผลต่างสต๊อกและกำไรจากรายงานเดียวกับหน้าเว็บ

แต่ละแอปใช้ระเบียนรายงานตามวันที่แบบ unique ใน schema ของตน เก็บข้อความและสถานะ PENDING/SENDING/SENT/FAILED/UNKNOWN เพื่อให้หลาย worker ส่งได้เพียงครั้งเดียวในกรณีปกติ หากหยุดกลางทางหรือผลส่งไม่แน่ชัด จะเก็บ UNKNOWN เพื่อให้ตรวจสอบก่อนตัดสินใจส่งใหม่ หาก worker หยุดหลายวัน จะสร้างรายงานเฉพาะวันก่อนหน้าล่าสุดเมื่อกลับมาทำงานหลังเวลาที่ตั้งไว้ และดำเนินคำขอ PENDING เดิมที่บันทึกไว้ต่อ ตั้งค่าเวลาเป็นค่าว่างเพื่อปิดสรุปรายวัน


## ตรวจสอบ

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## สถานะ

Foundation มี Next.js App Router ทั้งสองแอป Shared Packages, schema, migrations, seed, Auth.js, Compose development/production, PWA และ backup/restore scripts แล้ว โมดูล Farm รองรับข้อมูลหลัก รอบปลูก กิจกรรม ต้นทุน เก็บเกี่ยวและงานตามปฏิทิน ส่วน POS รองรับข้อมูลหลัก รับเข้า/คงเหลือ ช่องทางขาย Checkout และประวัติ/ยกเลิกบิลแบบคืนสต๊อก ผ่าน typecheck, lint, automated tests และ production build ทั้งสองแอป เพิ่ม stock adjustment, รายรับรายจ่าย, dashboard/report และ Discord worker แล้ว เพิ่ม Farm → POS Transfer, Bakery Recipe & Costing, CSV และ Discord daily summary แล้ว ทดสอบ production images ARM64/AMD64 ทั้งชุดล่าสุด 7 migrations, concurrency, สิทธิ์ฐานข้อมูลจริง, backup/restore ข้ามสถาปัตยกรรมตรงกัน 31 ตาราง และ flow ทั้งสองแอปผ่าน Chrome HTTPS local แล้ว ยังรอ webhook จริง, PWA บน iPhone จริงและ deployment ผ่าน Cloudflare Tunnel บน Mini PC ดูความคืบหน้าใน [chapter.md](chapter.md)

## Docker Development

นอกจากรันเฉพาะ PostgreSQL แล้ว สามารถสร้างและรัน Farm และ POS ใน container พร้อมกันได้ ตั้ง `CONTAINER_DATABASE_URL` ใน `.env` ให้ใช้ host `postgres` และรหัสผ่านเดียวกับ `POSTGRES_PASSWORD` แล้วตั้ง Auth Secret ทั้งสองแอปตามส่วน Authentication จากนั้นรัน

```sh
docker compose --profile apps up -d --build
```

Farm เปิดที่ `http://localhost:3000` และ POS เปิดที่ `http://localhost:3001` Docker จะรอ PostgreSQL ผ่าน health check และ migration เสร็จก่อนเริ่มแอป ทั้งสองแอป bind พอร์ตเฉพาะ loopback ของเครื่องพัฒนา

สำหรับรัน Seed ใน container พัฒนา ตั้ง `DEMO_SEED=true` แล้วใช้ `docker compose --profile apps run --rm migrate npm run db:seed` สามารถใช้ CLI จัดการบัญชีผ่าน migration image โดยเปลี่ยนคำสั่ง `npm run auth:provision -- ...` ในส่วน Authentication เป็น `docker compose --profile apps run --rm -T migrate npm run auth:provision -- ...`

## Docker Deployment และ Backup

รายละเอียดสำหรับ Mini PC, Xpenology และ Cloudflare Tunnel อยู่ใน [docker/README.md](docker/README.md) ใช้ `compose.deploy.yaml` แยกจาก Compose พัฒนา โดย PostgreSQL ไม่มี published port และข้อมูลอยู่ใน volume ของโปรเจกต์ Production

## PWA Installation

Farm และ POS มี manifest และไอคอนแยกกัน รองรับ standalone และ Apple Touch Icon สำหรับการติดตั้งบน iPhone ระบบ Service Worker จะลงทะเบียนเมื่อใช้ production build ใน secure context (HTTPS หรือ localhost)

1. เปิด HTTPS URL ของ Farm หรือ POS แล้วเข้าสู่ระบบเมื่อมีบัญชีพร้อมใช้งาน
2. บน iPhone เปิดใน Safari แล้วเลือก Share → Add to Home Screen เปิด Open as Web App หากมีตัวเลือก แล้วกด Add
3. บน Chrome หรือ Edge ที่รองรับ ให้ติดตั้งจากไอคอน Install ในแถบที่อยู่หรือเมนูของเบราว์เซอร์
4. ทำซ้ำสำหรับอีกแอป จะได้ไอคอน Farm สีเขียว และ POS สีน้ำตาล แยกกัน

### Offline และการตรวจสอบ cache

- Worker เก็บเฉพาะไอคอน, เอกสาร `/offline.html` และไฟล์ static ที่อนุญาตใต้ `/_next/static/` ซึ่งตอบกลับด้วย `Cache-Control: public` และ MIME type ที่ตรงกับ asset
- ข้อมูลธุรกิจ, หน้า Login และหน้า UI ที่ต้องยืนยันตัวตน, Auth API, API อื่น, RSC และรูปที่ผ่านตัวประมวลผลรูปภาพของ Next ใช้ network เท่านั้น ระบบไม่เก็บคำขอ POST หรือรายการธุรกิจไว้รอ sync
- หากเน็ตหลุดระหว่างใช้งานจะแจ้งเตือน หากเปิดหน้า UI ขณะออฟไลน์จะแสดงหน้า offline ภาษาไทยพร้อมปุ่มลองใหม่
- Cache ของ Farm และ POS แยกกัน และจำกัดจำนวน build assets ที่เก็บไว้ การแก้กฎ cache หรือไฟล์ไอคอนให้ปรับ `cacheVersion` ใน `packages/pwa/src/worker.ts` เพื่อให้ worker ใหม่ล้าง cache รุ่นเก่าของแอปนั้น

ทดสอบจาก production build หรือ deployment บนเครื่องทดสอบ โดยเปิดแอปออนไลน์จน Service Worker ทำงาน แล้วตรวจ Application → Cache Storage ใน DevTools ว่ามีเฉพาะ static assets ทดสอบ Offline และ Reload หน้า UI, เรียก API, กลับ Online และ Login/Logout ใหม่ ตรวจด้วย iPhone จริงผ่าน HTTPS ก่อนใช้งาน

โหมด `next dev` ไม่ลงทะเบียน Service Worker ใหม่ เพื่อไม่ให้ cache ของ production ปะปนกับไฟล์ระหว่างพัฒนา หากเคยทดสอบ PWA บน origin เดียวกัน ให้ unregister worker เดิมใน DevTools ก่อนใช้โหมด dev

## โมดูลข้อมูลหลัก Farm และ POS

เข้าสู่ระบบแล้ว Farm สามารถเปิดเมนูเพิ่มเติมเพื่อจัดการชนิดผัก สายพันธุ์ จำนวนวันจนเก็บเกี่ยว และพื้นที่ปลูกแบบแปลงดินหรือไฮโดรโปนิกส์ ส่วน POS ใช้เมนูสินค้าเพื่อจัดการหมวดหมู่ SKU ราคา หน่วยฐาน จุดแจ้งเตือนสต๊อก และ URL รูปสินค้าแบบ HTTPS (ไม่บังคับ)

ทั้งสองแอปรองรับค้นหา สร้างและแก้ไขรายการผ่านหน้าเว็บ ใช้สถานะเปิด/ปิดสำหรับพื้นที่ปลูก หมวดหมู่ และสินค้า ประวัติอ้างอิงเดิมจะเก็บไว้ หากพื้นที่ปลูกมีรอบปลูกแล้วจะเปลี่ยนวิธีปลูกไม่ได้ การแก้จำนวนวันเก็บเกี่ยวของสายพันธุ์ไม่เปลี่ยน snapshot ของรอบเดิม ใน POS หมวดหมู่ที่มีสินค้าเปิดขายต้องย้ายหมวดหมู่หรือปิดขายสินค้าก่อนปิดหมวดหมู่ SKU ที่มีสต๊อกหรือประวัติธุรกรรมจะเปลี่ยนหน่วยฐานไม่ได้ และการสร้างสินค้าใหม่จะสร้างยอดคงเหลือศูนย์พร้อมกันใน transaction เดียว

API ของ Farm คือ `/api/varieties` และ `/api/plots` ส่วน POS คือ `/api/categories` และ `/api/products` ใช้ GET สำหรับดูรายการ POST สำหรับสร้าง และ PUT ที่ `/<id>` สำหรับแก้ไขข้อมูลเต็มชุด ทุกคำขอตรวจ Session คำขอเขียนต้องมาจาก origin ของแอปและเป็น JSON ส่ง `priceThb` และ `minStock` เป็น decimal string เพื่อรักษาความแม่นยำ

### UI และ Tailwind CSS

UI ใช้ shared components และ Tailwind CSS 4 โหมดพัฒนาใช้ Tailwind Turbopack loader ส่วน Production Build รัน `build:css` ก่อน Next build เพื่อสร้าง CSS จาก Tailwind compiler โดยอัตโนมัติ จึงทดสอบ Build ได้ใน sandbox ที่ไม่อนุญาตให้ loader เปิดพอร์ตภายใน UI ปัจจุบันใช้ shared components ที่เขียนเองและ Lucide โดยยังไม่ได้ใช้ shadcn/ui


## รอบปลูก Farm และคลังสินค้า POS

Farm เปิดเมนูรอบปลูกเพื่อสร้างแผน บันทึกวันเพาะจริงและวันย้ายปลูก ระบบใช้วันตามประเทศไทยและจำนวนวันเก็บเกี่ยวที่ snapshot จากสายพันธุ์ อายุเริ่ม 0 วันเมื่อเพาะจริง กำหนดวันเก็บเกี่ยวคำนวณอัตโนมัติจากวันเพาะ (หรือวันวางแผนเมื่อยังไม่เพาะ) และสามารถกรอกวันเก็บเกี่ยวเองได้ ปิดรอบด้วยวันปิดรอบหลังวันเพาะ/ย้ายปลูกและประวัติเก็บเกี่ยวที่มีอยู่แล้ว เมื่อปิดแล้วจะไม่เปิดหรือแก้ไขโดยไม่มีขั้นตอน correction ที่ตรวจสอบได้

POS เปิดเมนูสินค้า → คลังสินค้า เพื่อดูยอดคงเหลือ ต้นทุนเฉลี่ย มูลค่าสต๊อก จุดแจ้งเตือน และประวัติสต๊อก รับสินค้าได้หลาย SKU ต่อใบ โดยระบุแหล่งซื้อหรือผลิตเอง จำนวน หน่วยฐาน ต้นทุนต่อหน่วย และค่าใช้จ่ายจัดสรรต่อบรรทัด เซิร์ฟเวอร์ตรวจหน่วยฐานและคำนวณด้วย Decimal พร้อมล็อกยอดตามลำดับ product_id ปัดมูลค่าแต่ละบรรทัดที่ทศนิยม 6 ตำแหน่งแบบ ROUND_HALF_UP และต้นทุนเฉลี่ยที่ 12 ตำแหน่ง

การสร้างรอบปลูกและการรับสินค้าใช้ request_id/hash สำหรับ retry ใบรับสินค้าเก็บ snapshot ชื่อ SKU และหน่วยเดิมรวมถึง line_no และห้ามแก้ไข/ลบประวัติ การ migrate ข้อมูลใบรับสินค้าเก่าจะเก็บชื่อและหน่วยสินค้าที่ทราบในปัจจุบัน และจัดลำดับบรรทัดตามวันสร้างและ ID

API Farm ใช้ GET/POST `/api/cycles` และ PUT `/api/cycles/<id>` ส่วน POS ใช้ GET `/api/inventory`, GET/POST `/api/inventory/receipts`, GET `/api/inventory/receipts/<id>` และ GET `/api/inventory/movements` ประวัติใช้ `?page=1` เป็นต้น ข้อมูลการรับสินค้าใช้ decimal string และ receivedAt แบบ ISO timestamp ที่มี timezone offset ผู้ทำรายการอ่านจาก Session ฝั่ง server

### ทดสอบพร้อมกันบน PostgreSQL จริง

ชุดทดสอบ `inventory-postgres.test.ts` จะทำงานเมื่อกำหนด `TEST_DATABASE_URL` ให้ชี้ไปยังฐานข้อมูลทดสอบแยกที่ชื่อลงท้าย `_test` ซึ่งผ่าน migration ด้วย role เจ้าของฐานข้อมูลแล้ว ตัวทดสอบสร้าง fixture จำลองคนละชุดในแต่ละรอบ ไม่ลบข้อมูลสต๊อกที่มีประวัติ

```sh
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
npm run test:db
```

กำหนดและ export `TEST_DATABASE_URL` ให้เรียบร้อยก่อนรันคำสั่ง ชุด concurrency ผ่านการทดสอบ PostgreSQL จริงบน Docker ในฐานทดสอบแยกแล้ว ส่วนทดสอบ transaction, retry, rounding และ rollback มี Prisma กับ PGlite สำหรับการทดสอบโดยไม่ต้องเปิด Docker

## กิจกรรมและต้นทุน Farm / Checkout POS

Farm เปิดหน้ารอบปลูกหรือเมนูเพิ่มเติมเพื่อบันทึกกิจกรรมและต้นทุนรายรอบ โดยรองรับการบันทึกย้อนหลัง รวมถึงต้นทุนเตรียมแปลงก่อนเพาะและรายการที่เกิดขึ้นไม่หลังวันปิดรอบ โดยต้นทุนจะถูกล็อกหลังโอนผลผลิตไป POS ครั้งแรก การปิดรอบต้องไม่ขัดกับวันของรายการที่มีอยู่ ประวัติเป็นแบบเพิ่มรายการ ใช้ request ID เพื่อป้องกันการส่งซ้ำ และอ่านผู้ทำรายการจาก Session

API คือ GET/POST `/api/activities` และ `/api/costs` ใช้ decimal string, วันที่ตามประเทศไทย และช่องบันทึกปุ๋ย A/B พร้อมปริมาณ/หน่วยตามที่ผู้ใช้ระบุ

POS เปิดเมนูเพิ่มเติม → ช่องทางขาย เพื่อกำหนดค่าธรรมเนียมเปอร์เซ็นต์หรือจำนวนบาท และเมนูขายเพื่อค้นสินค้า เลือกจำนวน/น้ำหนัก ส่วนลด ค่าธรรมเนียมจริง และยืนยันรับเงินเต็มบิลด้วยเงินสดหรือโอน (ผู้ขายยืนยันเอง) Server ตรวจราคาที่แสดงและหน่วยฐานกับข้อมูลล่าสุด คำนวณยอดด้วย Decimal และจัดสรรส่วนลดตามสัดส่วนสะสมของยอดสินค้าในลำดับ product ID ปัดเป็นสตางค์ โดยผลรวมตรงยอดบิล

Checkout ล็อก stock balances ตาม product ID คำนวณ COGS จากมูลค่าคงเหลือจริง ตัด stock บันทึกบิล/payment/movement และ low-stock outbox เมื่อยอดหลังขายถึงหรือต่ำกว่าจุดแจ้งเตือนใน transaction เดียว หากการบันทึกผิดพลาด rollback ทั้งหมด Retry ด้วย request ID และ payload เดิมคืนบิลเดิม แม้สินค้า/ช่องทางเปลี่ยนไปแล้ว รายการแจ้งเตือนยังรอ worker ในโมดูลถัดไป

API ใช้ GET/POST `/api/channels`, PUT `/api/channels/<id>`, POST `/api/sales` และ GET `/api/sales/<id>` หน้าบิล `/sales/<id>` แสดงผลหลังรับชำระ ส่วนประวัติรวมและ whole-bill void จะทำในโมดูลถัดไป

เพิ่มชุดทดสอบ `operations.test.ts` สำหรับ Farm logs, Checkout, rollback และ auth และ `sales-postgres.test.ts` สำหรับการแข่งขันขายหน่วยสุดท้ายและ replay พร้อมกันบน PostgreSQL จริง (ต้องกำหนด TEST_DATABASE_URL ตามหัวข้อก่อนหน้า)

## เก็บเกี่ยว งานประจำวัน และยกเลิกบิล

Farm เปิดเมนูเก็บเกี่ยวเพื่อบันทึกน้ำหนักใช้ได้และเสียหายหลายครั้งต่อรอบ ล็อกรอบปลูกใน transaction และใช้ request ID ป้องกันรายการซ้ำ ห้ามเพิ่มผลผลิตหลังปิดรอบ รายงานเบื้องต้นแยกรอบแสดงต้นทุนสะสมและต้นทุนต่อกิโลกรัม (ไม่มีผลผลิตแสดงว่าง; รอบเปิดเป็นค่าชั่วคราว)

เมนูงานมีปฏิทินรายเดือน เลือกวันและผู้รับผิดชอบ กำหนดวันเวลาตาม Asia/Bangkok บันทึกสถานะเสร็จ งานที่เสร็จจะรักษาประวัติไว้ การเพิ่มหรือเปลี่ยนกำหนดงานสร้าง durable notification สำหรับ Discord โดยใช้ task ID, due date และ channel เป็น unique key; worker จะตรวจสถานะและกำหนดล่าสุดก่อนส่งในโมดูลถัดไป API GET/POST `/api/harvests`, GET/POST `/api/tasks`, PUT `/api/tasks/<id>`

POS เปิดเมนูประวัติ เพื่อค้นหาเลขบิล/SKU/ชื่อสินค้า กรองวันที่ตามเวลาไทยและสถานะ ดูใบเสร็จดิจิทัลและยกเลิกทั้งบิลหลังผู้ขายยืนยันคืนเงินเต็มจำนวนจริง การยกเลิกล็อกบิลและสต๊อก คืนจำนวนและมูลค่าตามต้นทุน snapshot เดิม บันทึกเหตุผล ผู้ยกเลิก และ movement แบบ atomic เก็บ payment เดิมและแสดงยอดคืนเงินจากบิลเดิม ไม่มีการสร้างรายจ่ายซ้ำจากการคืนเงิน กรณีสินค้าคืนเสียหายให้ลง adjustment เมื่อโมดูลดังกล่าวพร้อม

API GET `/api/sales` รองรับ page, from, to, status, query และ POST `/api/sales/<id>/void` ใช้ request ID เพื่อคืนผลเดิมเมื่อ retry และปฏิเสธการยกเลิกซ้ำด้วยคำขอใหม่

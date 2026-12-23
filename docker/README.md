# Docker Deployment

สำหรับ Mini PC / Xpenology ที่มี Docker Compose และ Cloudflare Tunnel อยู่แล้ว Build บน Mac แล้วโอน Release Bundle ไปยัง Mini PC ที่รองรับ Compose v2 ชุดนี้ใช้ PostgreSQL 17, Node.js 22 และ Next.js standalone image สำหรับแต่ละแอป

## เตรียมค่า

- คัดลอก `.env.deploy.example` เป็น `.env.deploy` เก็บไฟล์นี้ในพื้นที่ที่จำกัดสิทธิ์
- สร้างรหัสผ่านแต่ละ role และ Auth Secret แยกกันด้วย `openssl rand -hex 32` ตั้ง URL ของฐานข้อมูลให้รหัสผ่านตรงกับ role และ host เป็น `postgres`
- ตั้ง `FARM_AUTH_URL` และ `POS_AUTH_URL` เป็น HTTPS origin จริงของแอปแต่ละตัว
- ตั้ง `CLOVER_TUNNEL_NETWORK` เป็นชื่อ network ที่มี Cloudflare Tunnel container อยู่แล้ว หากต้องสร้าง network ใหม่ ให้เชื่อม container เดิมเข้า network ด้วยคำสั่ง Docker ของผู้ดูแล
- สำหรับ NAS ติดตั้งใหม่ สร้าง /volume1/docker/KindleCloverApp/postgres-data และตั้ง `POSTGRES_DATA_SOURCE` เป็น path นี้ ให้ Hyper Backup ครอบคลุม shared folder docker ทั้งหมด

PostgreSQL ใช้ที่เก็บข้อมูลถาวร และไม่มี published port หากเคย deploy ด้วย named volume ให้คง `POSTGRES_DATA_SOURCE=postgres_data` หรือค่าปริยายเพื่อใช้ข้อมูลเดิม การเปลี่ยนเป็น host path ต้องย้ายข้อมูลก่อน

| Role | สิทธิ์ |
|---|---|
| `kindle_admin` | สร้าง database และ roles ครั้งแรก |
| `kindle_migrator` | เจ้าของ database, migration และจัดการบัญชี |
| `kindle_farm` | อ่านบัญชีและจัดการ rate limit ร่วม พร้อม DML ใน `farm` |
| `kindle_pos` | อ่านบัญชีและจัดการ rate limit ร่วม พร้อม DML ใน `pos` |

การ initialize roles ทำครั้งเดียวเมื่อที่เก็บข้อมูล PostgreSQL ว่าง การเปลี่ยนรหัสผ่านในไฟล์ environment ภายหลังต้องเปลี่ยน role password ใน PostgreSQL ให้ตรงกันด้วย

## Build และเริ่มใช้งาน

ตรวจ Compose ก่อน build โดยไม่แสดงค่าของ secret

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml config --quiet
docker compose --env-file .env.deploy -f compose.deploy.yaml build migrate farm-app pos-app
docker compose --env-file .env.deploy -f compose.deploy.yaml up -d
```

ตั้งแต่ migration `202612230001_farm_transfer` เป็นต้นไป POS อ่านเฉพาะ view ผลผลิตของรอบที่ปิดแล้วและใช้ฟังก์ชันล็อกรอบที่ได้รับสิทธิ์ EXECUTE จาก migration role ส่วน Farm อ่าน view รอบที่โอนสำเร็จเพื่อป้องกันการแก้ต้นทุนหลังโอน การเปิดใช้ฟังก์ชันนี้ต้องรัน migration และ grant-runtime ของ revision เดียวกันตามขั้นตอนปกติ

Migration ทำงานเป็น container แบบ one-shot และกำหนดสิทธิ์ของ runtime roles หลัง migration สำเร็จ Farm และ POS เริ่มเมื่อ database healthy และ migration สำเร็จเท่านั้น ตรวจสถานะด้วย `docker compose --env-file .env.deploy -f compose.deploy.yaml ps -a`

กำหนด Public Hostname ใน Cloudflare Tunnel ให้ชี้ไปที่ `http://farm-app:3000` และ `http://pos-app:3000` ตามลำดับ จำกัดผู้เข้าถึงด้วยนโยบายของ Tunnel และ Authentication ของแอป ทดสอบ HTTPS, Login และ Health Check ของทั้งคู่ก่อนให้ผู้ใช้จริงเข้าถึง

สร้างหรือปิดบัญชีผ่าน CLI จาก README หลัก โดยเปลี่ยนคำสั่ง `npm run auth:provision -- ...` เป็น `docker compose --env-file .env.deploy -f compose.deploy.yaml run --rm -T migrate npm run auth:provision -- ...` และส่งข้อมูลผ่าน stdin เหมือนเดิม

สามารถ build แอปแยกกันได้ด้วย `docker compose --env-file .env.deploy -f compose.deploy.yaml build farm-app` หรือ `build pos-app` การอัปเกรดที่เปลี่ยน schema ต้องใช้ migration ของ revision เดียวกับแอปและตรวจความเข้ากันได้กับแอปอีกตัวด้วย

## อัปเกรด

ใช้ release และ migration revision เดียวกัน ตรวจสุขภาพหลัง deploy ตาม [คู่มือ Production ภาษาไทย](../docs/Kindle-Clover-Production-Deployment-TH.md) เก็บตำแหน่งข้อมูล PostgreSQL เดิมไว้เสมอ สำหรับ NAS ที่ใช้ Hyper Backup ระดับไฟล์ ให้หยุด PostgreSQL ระหว่างสำรอง หรือใช้ snapshot ที่สอดคล้องกันทั้งฐานข้อมูล ตาม [PostgreSQL 17](https://www.postgresql.org/docs/17/backup-file.html) และ [Synology](https://kb.synology.com/en-my/DSM/tutorial/How_do_I_back_up_Docker_containers)

## สถานะการตรวจสอบ

ทดสอบด้วย Docker Desktop บน Mac โดยใช้ Compose project ทดสอบแยก และ PostgreSQL 17 พร้อมข้อมูล fixture

- Production images ของ migration, Farm และ POS build และ startup สำเร็จทั้ง linux/arm64 และ linux/amd64 (emulation บน Mac) โดย AMD64 ทดสอบฐานเปล่าด้วย PostgreSQL x86_64 จริงภายใน container
- อัปเกรดชุด fixture เดิมจาก migration 4 รายการเป็น 7 รายการ ตรวจ digest ของ 23 ตารางธุรกิจเดิมตรงกันทั้งหมดหลังอัปเกรด; ติดตั้งฐานเปล่าทั้ง 7 migrations บน AMD64 ผ่าน
- Runtime role grants ทดสอบจริง: Farm/POS แยก schema, โอนผลผลิตผ่าน view และฟังก์ชันที่จำกัดสิทธิ์
- ทดสอบ Chrome ผ่าน HTTPS proxy local บน ARM64/AMD64: Owner/Member, transfer, bakery, packaging, checkout/void, CSV, Secure Cookie, PWA static cache, offline fallback และ viewport iPhone 13
- Worker daily summary ทดสอบผ่าน mock delivery ใน runtime containers ทั้งสอง architecture รวมถึง concurrent claim; รอ webhook จริง

### ขั้นตอนตรวจบน Mini PC/Xpenology ก่อนใช้งานจริง

ทำตาม [คู่มือ Production ภาษาไทย](../docs/Kindle-Clover-Production-Deployment-TH.md) สำหรับการ build AMD64 บน Mac, โอน release, สร้าง environment และ deploy ผ่าน Terminal หรือ Portainer ตรวจตำแหน่งข้อมูล PostgreSQL, migration, health, Cloudflare Access, HTTPS, iPhone และ Discord webhook หากใช้งาน

เปิด worker ด้วย profile notifications หลังตั้งค่า FARM_DISCORD_WEBHOOK_URL และ/หรือ POS_DISCORD_WEBHOOK_URL ในไฟล์ .env.deploy และ build migration image แล้ว

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml --profile notifications up -d worker
```

Worker ใช้ DB role ของแต่ละแอปแยกกันและมี network สำหรับ HTTPS ขาออกโดยไม่มีพอร์ตที่ publish


### Discord สรุปประจำวัน

ตั้ง DISCORD_DAILY_SUMMARY_TIME=08:00 ใน .env.deploy เพื่อส่งสรุปของวันก่อนหน้าตาม Asia/Bangkok บริการ worker จะใช้ webhook ที่ตั้งไว้ของแต่ละแอป หากเว้นค่าว่างจะยังส่งเฉพาะแจ้งเตือนงานและสต๊อกตามปกติ รัน migration 202612230003_daily_summary เพื่อเพิ่มตาราง farm.daily_summaries และ pos.daily_summaries ก่อนเปิด worker image รุ่นใหม่ ระเบียนรายงานมีวันที่ unique และสถานะการส่งสำหรับตรวจสอบภายหลัง

ทดสอบการสร้างข้อความและการ claim พร้อมกันด้วยตัวส่งจำลองแล้ว การส่งไปยัง Discord จริงต้องมี webhook ของผู้ใช้และเปิด worker ในสภาพแวดล้อมที่ต้องการ

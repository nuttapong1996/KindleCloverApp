# Docker Deployment

สำหรับ Mini PC / Xpenology ที่มี Docker Compose และ Cloudflare Tunnel อยู่แล้ว ตรวจสอบว่า Container Manager รองรับ Compose v2 และ BuildKit ก่อนใช้งานจริง ชุดนี้ใช้ PostgreSQL 17, Node.js 22 และ Next.js standalone image สำหรับแต่ละแอป

## เตรียมค่า

- คัดลอก `.env.deploy.example` เป็น `.env.deploy` เก็บไฟล์นี้และไฟล์ backup ในพื้นที่ที่จำกัดสิทธิ์
- สร้างรหัสผ่านแต่ละ role และ Auth Secret แยกกันด้วย `openssl rand -hex 32` ตั้ง URL ของฐานข้อมูลให้รหัสผ่านตรงกับ role และ host เป็น `postgres`
- ตั้ง `FARM_AUTH_URL` และ `POS_AUTH_URL` เป็น HTTPS origin จริงของแอปแต่ละตัว
- ตั้ง `CLOVER_TUNNEL_NETWORK` เป็นชื่อ network ที่มี Cloudflare Tunnel container อยู่แล้ว หากต้องสร้าง network ใหม่ ให้เชื่อม container เดิมเข้า network ด้วยคำสั่ง Docker ของผู้ดูแล
- ตั้ง `BACKUP_DIR` เป็น absolute path ของ directory ที่มีอยู่แล้วบนพื้นที่จัดเก็บสำรองแยกจาก HDD ที่เก็บฐานข้อมูล

PostgreSQL ใช้ volume ของโปรเจกต์ `kindle-clover-prod` แยกจาก `kindle-clover-dev` และไม่ publish พอร์ตออกสู่ host

| Role | สิทธิ์ |
|---|---|
| `kindle_admin` | สร้าง database และ roles ครั้งแรก |
| `kindle_migrator` | เจ้าของ database, migration และจัดการบัญชี |
| `kindle_farm` | อ่านบัญชีและจัดการ rate limit ร่วม พร้อม DML ใน `farm` |
| `kindle_pos` | อ่านบัญชีและจัดการ rate limit ร่วม พร้อม DML ใน `pos` |
| `kindle_backup` | อ่าน schema ทั้งหมดของกิจการและ migration history สำหรับ backup |

การ initialize roles ทำครั้งเดียวเมื่อ volume PostgreSQL ว่าง การเปลี่ยนรหัสผ่านในไฟล์ environment ภายหลังต้องเปลี่ยน role password ใน PostgreSQL ให้ตรงกันด้วย

## Build และเริ่มใช้งาน

ตรวจ Compose ก่อน build โดยไม่แสดงค่าของ secret

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml config --quiet
docker compose --env-file .env.deploy -f compose.deploy.yaml build migrate farm-app pos-app
docker compose --env-file .env.deploy -f compose.deploy.yaml up -d
```

Migration ทำงานเป็น container แบบ one-shot และกำหนดสิทธิ์ของ runtime roles หลัง migration สำเร็จ Farm และ POS เริ่มเมื่อ database healthy และ migration สำเร็จเท่านั้น ตรวจสถานะด้วย `docker compose --env-file .env.deploy -f compose.deploy.yaml ps -a`

กำหนด Public Hostname ใน Cloudflare Tunnel ให้ชี้ไปที่ `http://farm-app:3000` และ `http://pos-app:3000` ตามลำดับ จำกัดผู้เข้าถึงด้วยนโยบายของ Tunnel และ Authentication ของแอป ทดสอบ HTTPS, Login และ Health Check ของทั้งคู่ก่อนให้ผู้ใช้จริงเข้าถึง

สร้างหรือปิดบัญชีผ่าน CLI จาก README หลัก โดยเปลี่ยนคำสั่ง `npm run auth:provision -- ...` เป็น `docker compose --env-file .env.deploy -f compose.deploy.yaml run --rm -T migrate npm run auth:provision -- ...` และส่งข้อมูลผ่าน stdin เหมือนเดิม

สามารถ build แอปแยกกันได้ด้วย `docker compose --env-file .env.deploy -f compose.deploy.yaml build farm-app` หรือ `build pos-app` การอัปเกรดที่เปลี่ยน schema ต้องใช้ migration ของ revision เดียวกับแอปและตรวจความเข้ากันได้กับแอปอีกตัวด้วย

## Backup

บริการ `backup` สร้าง PostgreSQL archive แบบ custom format ใน `BACKUP_DIR` ตรวจรายการใน archive ก่อนเปลี่ยนชื่อไฟล์ให้เป็น `.dump` และเก็บสิทธิ์ไฟล์ส่วนตัว ไม่บันทึกข้อมูลในตารางลง log

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml run --rm backup
```

เมื่อระบบใช้งานจริง ตั้ง DSM Task Scheduler ให้รันคำสั่งนี้ตามรอบที่ต้องการ ตรวจ exit status และพื้นที่จัดเก็บเป็นระยะ การลบ archive เก่าให้กำหนดตามนโยบายเก็บรักษาของกิจการ การสำรองไฟล์ upload จะเพิ่มพร้อมโมดูลที่จัดเก็บไฟล์

## Restore Test

ตั้ง `RESTORE_TEST_PASSWORD` แยกต่างหากใน `.env.deploy` จากนั้นเลือกชื่อไฟล์ `.dump` ที่สร้างโดย backup container

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml --profile restore run --rm restore-test kindle-clover-YYYYMMDDTHHMMSSZ-XXXXXX.dump
```

Compose จะสร้าง PostgreSQL สำหรับ Restore Test ซึ่งใช้ tmpfs และ network แยกกัน สคริปต์ปฏิเสธฐานข้อมูลปลายทางอื่น ตรวจว่าฐานทดสอบว่าง เรียก `pg_restore` แบบ single transaction แล้วตรวจ schema และ migration history หากทดสอบเสร็จแล้วให้หยุดและนำ container ทดสอบออกเท่านั้น

```sh
docker compose --env-file .env.deploy -f compose.deploy.yaml --profile restore stop restore-db
docker compose --env-file .env.deploy -f compose.deploy.yaml --profile restore rm -f restore-db
```

## อัปเกรดและกู้คืน

ก่อน migration ของ revision ใหม่ ให้ backup จากฐานที่กำลังใช้งานและทดสอบ restore ก่อน การเรียก backup ไม่มี dependency กับ migration เพื่อให้สำรองฐานเดิมได้ก่อนอัปเกรด เก็บ image หรือ revision ของสองแอปที่สอดคล้องกับ archive ไว้

หาก migration มีปัญหา ให้หยุดการเขียนข้อมูลทั้งสองแอป ประเมินสถานะ migration และใช้ archive ที่ตรวจสอบแล้วกู้คืนไปยัง PostgreSQL instance ใหม่พร้อม volume ใหม่ โดยเรียก `pg_restore --exit-on-error --single-transaction --no-owner --no-privileges` ด้วย role เจ้าของฐานข้อมูล จากนั้นใช้ migration image ของ revision ที่สอดคล้องกันเพื่อกำหนดสิทธิ์ runtime อีกครั้ง ตรวจ health, schema, จำนวนรายการและ flow สำคัญก่อนสลับการเชื่อมต่อของแอป เก็บ volume เดิมไว้จนกว่าจะตรวจสอบการกู้คืนสำเร็จ

## สถานะการตรวจสอบ

Docker daemon ถูกจำกัดสิทธิ์ในสภาพแวดล้อมพัฒนา จึงยังต้องทดสอบ build image, migration, startup, backup/restore จริง และ Cloudflare Tunnel บนเครื่องทดสอบ ขั้นตอน Worker สำหรับ Discord จะเพิ่มพร้อมโมดูล notification

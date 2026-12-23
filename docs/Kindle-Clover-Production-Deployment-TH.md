# คู่มือเตรียมโค้ดสู่ Production และ Deploy จริง

**Kindle Clover Farm & POS — Mini PC / Xpenology**

รุ่นอ้างอิงสำหรับคู่มือนี้ 0e0f17a (23 ธันวาคม 2569) · PostgreSQL 17 · Node.js 22 · Next.js 16 · Docker Compose

เป้าหมายคือเปลี่ยนจากระบบ MVP ที่ผ่านการทดสอบในเครื่องพัฒนาเป็นระบบใช้งานจริงบน Mini PC Intel i5-6500T, RAM 16 GB, HDD 1 TB และ Xpenology ที่มี Cloudflare Tunnel อยู่แล้ว

## เส้นทางการนำระบบขึ้นใช้งาน

| ขั้น | สถานที่ | ผลที่ต้องการ | หน้า |
|---|---|---|---|
| A | Mac / เครื่องพัฒนา | ตรวจโค้ดและทดสอบ release ที่เลือก | 2–3 |
| B | Mini PC | เตรียม Docker, พื้นที่ backup, network และ secret | 4–7 |
| C | Mini PC | Build image AMD64, migrate และเปิดสองแอป | 8–9 |
| D | Cloudflare | ตั้ง HTTPS hostnames และ Access | 10 |
| E | Mini PC / iPhone | ตรวจบัญชี สิทธิ์ ธุรกรรม และเปิดใช้ | 11–12 |
| F | หลังเปิดใช้ | Backup/restore ตรวจสุขภาพระบบ และอัปเกรด | 13–16 |

> **สถานะปัจจุบัน:** รุ่นล่าสุดผ่าน automated tests 69/69, Docker ARM64/AMD64, migration 7 รายการ และ backup/restore ข้ามสถาปัตยกรรมตรงกันครบ 31 ตารางในชุดทดสอบบน Mac แล้ว ยังต้องตรวจเครื่อง Mini PC จริง, HTTPS domain, iPhone จริง และ Discord webhook จริงก่อนเปิดบริการ

**วิธีอ่านคู่มือ:** ตัวอย่างใช้ path และ domain สมมติ ให้แทนค่าตามเครื่องจริงก่อนรัน คำสั่งในส่วน Mac กับ Mini PC ถูกระบุแยกกัน ไฟล์ Markdown ฉบับนี้เหมาะสำหรับคัดลอกคำสั่ง ส่วน PDF เหมาะสำหรับอ่านและพิมพ์

<!-- pagebreak -->

## A1. เตรียมโค้ดจาก MVP เป็น Production

โปรเจกต์มีเส้นทาง production อยู่แล้วใน docker/Dockerfile และ compose.deploy.yaml จึงเริ่มจาก release ที่ตรวจสอบได้ แล้วแก้ข้อกำหนดที่ยังจำเป็นสำหรับธุรกิจจริง

### สถานะที่มีอยู่ในโค้ด

- Next.js standalone build แยก Farm/POS; container รันด้วยผู้ใช้ node และมี health check
- Prisma migration แบบ one-shot ใช้ role เจ้าของฐานข้อมูลเฉพาะงาน migration
- Auth.js, session 8 ชั่วโมง, Secure/HttpOnly cookies เมื่อใช้ HTTPS, ตรวจ session และ origin สำหรับการเขียน
- แยก DB role ของ Farm, POS, migration และ backup; transaction และ request ID สำหรับธุรกรรมสำคัญ
- มี audit ของธุรกรรม, history, CSV, worker แจ้งเตือน และสคริปต์ backup/restore

### สิ่งที่ต้องตัดสินใจก่อนเปิดใช้จริง

| ประเด็น | การดำเนินการ |
|---|---|
| สิทธิ์พนักงาน | ปัจจุบัน OWNER/MEMBER เป็นข้อมูลบทบาทในบัญชี แต่ business API ใช้ session เป็นหลัก ให้ถือว่าบัญชี active มีสิทธิ์ใช้งานธุรกิจร่วมกัน หากต้องแยกสิทธิ์การคืนบิล ปรับสต๊อก หรือดูการเงิน ต้องเพิ่ม RBAC ฝั่ง server และ test ก่อนเปิดให้พนักงานกลุ่มนั้นใช้ |
| ข้อมูลจริง | กำหนด SKU, แปลงปลูก, ต้นทุนตั้งต้น และบัญชีจริง ห้ามนำ seed หรือ backup fixture ไปใช้เป็นฐานจริง |
| ความปลอดภัย | ทบทวน dependency, secret, การเข้าถึง Cloudflare Access, HTTPS และ no-store ของข้อมูลส่วนตัว |
| การใช้งาน | ตรวจ PWA บน iPhone จริงและ workflow ที่ธุรกิจใช้ ตรวจข้อจำกัดการทำงานออนไลน์และรายงานเพื่อบริหารภายใน |
| การปฏิบัติการ | กำหนดผู้ดูแลระบบ รอบ backup, ขั้นตอนกู้คืน, ผู้รับแจ้งเหตุ และช่วงเวลาบำรุงรักษา |

> หากต้องแบ่งสิทธิ์ตามบทบาทหรือรองรับการขายออฟไลน์ ให้ทำการพัฒนาและตรวจ regression ก่อน release ที่เกี่ยวข้อง ระบบปัจจุบันเหมาะกับกลุ่มผู้ใช้ที่ได้รับอนุญาตและไว้วางใจร่วมกัน

อ่านเพิ่มเติม [Next.js production checklist](https://nextjs.org/docs/app/guides/production-checklist) และ [Prisma Migrate v7](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate)

<!-- pagebreak -->

## A2. ตรวจ Release Candidate บน Mac

ทำงานใน checkout ของรุ่นที่จะปล่อย แยกจากข้อมูลจริง ตรวจว่า git status สะอาดและ dependency lockfile อยู่ใน Git

~~~sh
git status --short --branch
git rev-parse HEAD
npm ci
npm run db:generate
npm run db:validate
npm run typecheck
npm run lint
npm audit
~~~

ใช้ Node.js ตาม package.json (อย่างน้อย 22.13) กับ package-lock.json และ allowScripts ที่ตรวจไว้แล้ว หาก audit พบช่องโหว่ให้แก้ dependency ที่เกี่ยวข้องและทดสอบซ้ำ หลีกเลี่ยง npm audit fix --force ที่เปลี่ยนเวอร์ชันหลักโดยไม่ตรวจผล หากมี migration ใหม่ ให้ตรวจ SQL และทดสอบทั้งฐานว่างและฐานที่มีข้อมูลเดิม

### ทดสอบด้วย PostgreSQL แยก

จัดเตรียม PostgreSQL 17 development ตาม README และฐานทดสอบเฉพาะที่ชื่อลงท้าย _test จากนั้นตั้ง TEST_DATABASE_URL ด้วยค่าฐานทดสอบใน shell สำหรับงานนี้ หลีกเลี่ยงค่าจริงของ production

~~~sh
# หลังตั้ง TEST_DATABASE_URL เป็นฐานทดสอบแล้ว
DATABASE_URL="$TEST_DATABASE_URL" npm run db:migrate
npm run db:generate
npm test
DOCKER_BUILD=1 NEXT_TELEMETRY_DISABLED=1 npm run build
git diff --check
git status --short
~~~

เกณฑ์ผ่านของรุ่นอ้างอิงคือ 69 tests ผ่าน ไม่มีข้ามเมื่อเปิด PostgreSQL test จริง, lint/typecheck/build ผ่าน และ npm audit ไม่มีช่องโหว่ในรอบตรวจล่าสุด การตรวจ dependency ต้องทำซ้ำในวันปล่อยรุ่น

### เตรียม commit ที่จะ deploy

- เก็บ migration ที่เคย deploy แล้วไว้ตามเดิม หากแก้ schema ให้เพิ่ม migration ใหม่
- ตรวจ commit ที่มีการเปลี่ยน schema, API, สต๊อก, รายงาน และสิทธิ์การเข้าถึง
- จด full commit SHA, รายการ migration และผลทดสอบไว้เป็น release record; push commit ที่ตรวจแล้วขึ้น GitHub
- ไม่เก็บ .env, .env.deploy, token, รหัสผ่าน, ไฟล์ backup หรือข้อมูลจริงใน Git และ build context

Production ใช้ prisma migrate deploy ผ่าน container migrate ของโครงการ ส่วน migrate dev, db push และ migration reset ใช้เฉพาะงานพัฒนาที่ควบคุมได้ [Prisma CLI v7 migrate deploy](https://www.prisma.io/docs/cli/v7/migrate/deploy)

<!-- pagebreak -->

## B1. เข้าใจโครงสร้าง Production

Mini PC ทำหน้าที่รัน Docker Compose project ชื่อ kindle-clover-prod โดยใช้ PostgreSQL volume ถาวร

~~~text
iPhone / Browser
       | HTTPS
Cloudflare Access + Tunnel
       | existing cloudflared container
       | external Docker network
   +---+------------------+
   |                      |
farm-app:3000         pos-app:3000
   |                      |
   +---- internal database network ----+
                  postgres:5432
                postgres_data volume
                 /           \
            migrate       backup -> external disk
~~~

Worker เข้าถึง DB ผ่าน role ของแต่ละแอป และมี network สำหรับ HTTPS ขาออกเพื่อส่ง Discord ไม่มีการ publish port PostgreSQL หรือ app port สู่ภายนอกใน compose.deploy.yaml

| Service / image | หน้าที่ |
|---|---|
| postgres / postgres:17-alpine | PostgreSQL 17, persistent named volume |
| migrate / kindle-clover-migration:prod | schema migration, grant-runtime, CLI บัญชี |
| farm-app / kindle-clover-farm:prod | Farm production standalone |
| pos-app / kindle-clover-pos:prod | POS production standalone |
| worker / migration image | Discord worker (profile notifications) |
| backup / PostgreSQL image | archive ผ่าน read-only role (profile ops) |
| restore-db + restore-test | ทดสอบกู้คืนบน tmpfs แยก (profile restore) |

### โครงสร้างไฟล์ที่ใช้จริง

- compose.deploy.yaml — production entry point; ไม่ใช้ compose.yaml ของ development
- docker/Dockerfile — multi-stage build, npm ci, db generate, Next standalone
- docker/init-production.sh — สร้าง role ครั้งแรกเมื่อ volume ว่าง
- docker/grant-runtime.sql — ตรวจและกำหนดสิทธิ์หลัง migration/restore
- packages/database/prisma/migrations/ — migration ทั้ง 7 รายการในรุ่นนี้

อ่านเพิ่มเติม [Docker Compose ใน production](https://docs.docker.com/compose/how-tos/production/) · [Networking in Compose](https://docs.docker.com/compose/how-tos/networking/)

<!-- pagebreak -->

## B2. ตรวจเครื่อง Mini PC และรับ Source Code

ทำงานใน SSH หรือ terminal ของ DSM/Xpenology ด้วยบัญชีผู้ดูแลที่ได้รับอนุญาตให้ใช้ Docker ตรวจเวอร์ชัน Container Manager และการรองรับ Compose v2/BuildKit ของเครื่องจริงก่อน

~~~sh
uname -m
docker version
docker compose version
docker buildx version
command -v git
command -v openssl
docker info --format '{{.Architecture}}'
df -h
free -h
date
~~~

ผลที่ต้องการคือ x86_64 หรือ amd64, Docker Engine และ Compose v2 ทำงาน, เวลาเครื่องถูกต้อง และเหลือพื้นที่สำหรับ build cache, image, database และ backup แยกกัน ค่า RAM/พื้นที่ว่างต้องตรวจบนเครื่องจริง หลีกเลี่ยงการ build พร้อมงานหนักบน HDD/RAM ของเครื่อง

### เตรียม repository

ตัวอย่าง path บน DSM คือ /volume1/docker/KindleCloverApp ให้ใช้ volume และสิทธิ์ที่มีอยู่จริง

~~~sh
cd /volume1/docker
git clone https://github.com/nuttapong1996/KindleCloverApp.git
cd KindleCloverApp
git fetch origin main
git checkout --detach 0e0f17a3d3a6ad710d40b49bcaf94ea70ac65f24
git rev-parse HEAD
git status --short
~~~

หากใช้ revision ใหม่ที่ผ่านการทดสอบแล้ว ให้แทน SHA ข้างต้น หาก repo เป็น private ให้ใช้สิทธิ์ Git ที่ผู้ดูแลอนุมัติ เช่น deploy key อ่านอย่างเดียวหรือวิธี authentication ที่ปลอดภัย หรือถ่ายโอน source archive ของ revision เดียวกัน หลีกเลี่ยง token ที่ฝังใน URL หรือ shell history

### วิธีจัดการผ่าน DSM

แนะนำใช้ Compose CLI สำหรับโปรเจกต์นี้ เพื่อระบุไฟล์ compose.deploy.yaml, --env-file .env.deploy และ project name ได้ชัดเจน Container Manager สามารถตรวจ Project, Containers, Logs และ resource usage ได้ตามรุ่นที่รองรับ ใช้คำสั่ง/เมนู Stop เมื่อต้องหยุดบริการ และเก็บ volume ไว้ หากไม่แน่ใจเมนู Clean/Delete ให้หลีกเลี่ยงบนฐานข้อมูลจริง

[คู่มือ Synology Container Manager — Project](https://kb.synology.com/en-global/DSM/help/ContainerManager/docker_project)

<!-- pagebreak -->

## B3. เตรียม Network และพื้นที่ Backup

โปรเจกต์ต้องเข้าถึง cloudflared เดิมผ่าน external Docker network ที่ใช้ร่วมกันเท่านั้น ให้ใช้เครือข่ายที่มีอยู่และเหมาะกับ Cloudflare Tunnel หรือสร้าง bridge network เฉพาะเมื่อจำเป็น

~~~sh
docker ps --format 'table {{.Names}}\t{{.Image}}'
docker network ls
docker network inspect kindle-clover-tunnel
~~~

ถ้ายังไม่มีเครือข่ายนี้และตัดสินใจใช้ชื่อดังกล่าว ให้สร้างครั้งเดียว

~~~sh
docker network create kindle-clover-tunnel
# แทน cloudflared-existing ด้วยชื่อ container จริง
docker network connect kindle-clover-tunnel cloudflared-existing
~~~

ใช้คำสั่ง connect เฉพาะ container ที่ยังไม่ได้เชื่อม ตรวจจาก docker network inspect หลังดำเนินการ ไม่ต้องเชื่อม cloudflared เข้ากับ internal database network หลีกเลี่ยงการให้หลาย stack ที่มีชื่อ service farm-app/pos-app ซ้ำกันอยู่บน network เดียวกับ tunnel

### เตรียมพื้นที่ backup แยกจากฐานข้อมูล

ตัวอย่าง /volumeUSB1/usbshare/kindle-backups เป็นเพียงตัวอย่าง ต้องตรวจชื่อ mount และพื้นที่จริงก่อน ห้ามสร้าง path บน volume ระบบโดยเข้าใจผิดว่าเป็น USB disk ที่ยังไม่ได้ mount

~~~sh
df -h
ls -ld /volumeUSB1/usbshare
mkdir -p /volumeUSB1/usbshare/kindle-backups
chmod 700 /volumeUSB1/usbshare/kindle-backups
ls -ld /volumeUSB1/usbshare/kindle-backups
~~~

ดำเนินการเมื่อยืนยันว่า path เป็นสื่อจัดเก็บที่ต้องการและบัญชีดำเนินการมีสิทธิ์ ควรมีสำเนาอีกชุดนอกเครื่องหรือสื่อถอดเก็บ หาก USB mount หาย ให้ตรวจ mount ก่อนรัน backup เพราะ bind path ที่ชี้ผิดอาจทำให้ข้อมูลอยู่บน disk เดียวกับฐานจริง

[Docker Compose — networks และ service name](https://docs.docker.com/compose/how-tos/networking/)

<!-- pagebreak -->

## B4. สร้างไฟล์ .env.deploy บน Server

ตั้งค่า domain, network และ path จริงก่อนรันบล็อกด้านล่าง ตัวอย่างใช้ openssl สร้าง secret แบบ hex ที่ใช้กับ URL ได้ และสร้างไฟล์ใหม่เฉพาะเมื่อยังไม่มี .env.deploy

~~~sh
(
set -eu
umask 077
test ! -e .env.deploy || { echo 'env already exists'; exit 1; }

farm_origin=https://farm.example.com
pos_origin=https://pos.example.com
tunnel_net=kindle-clover-tunnel
backup_dir=/volumeUSB1/usbshare/kindle-backups

if [ "$farm_origin" = https://farm.example.com ] ||
   [ "$pos_origin" = https://pos.example.com ]; then
  echo "Set the real HTTPS domains first"; exit 1
fi
test -d "$backup_dir"
docker network inspect "$tunnel_net" >/dev/null

admin_pw=$(openssl rand -hex 32)
migrate_pw=$(openssl rand -hex 32)
farm_pw=$(openssl rand -hex 32)
pos_pw=$(openssl rand -hex 32)
backup_pw=$(openssl rand -hex 32)
farm_secret=$(openssl rand -hex 32)
pos_secret=$(openssl rand -hex 32)
restore_pw=$(openssl rand -hex 32)

cat > .env.deploy <<EOF
POSTGRES_ADMIN_PASSWORD=$admin_pw
MIGRATOR_PASSWORD=$migrate_pw
FARM_DB_PASSWORD=$farm_pw
POS_DB_PASSWORD=$pos_pw
BACKUP_DB_PASSWORD=$backup_pw
MIGRATION_DATABASE_URL=postgresql://kindle_migrator:$migrate_pw@postgres:5432/kindle_clover
FARM_DATABASE_URL=postgresql://kindle_farm:$farm_pw@postgres:5432/kindle_clover
POS_DATABASE_URL=postgresql://kindle_pos:$pos_pw@postgres:5432/kindle_clover
FARM_AUTH_SECRET=$farm_secret
POS_AUTH_SECRET=$pos_secret
FARM_AUTH_URL=$farm_origin
POS_AUTH_URL=$pos_origin
CLOVER_TUNNEL_NETWORK=$tunnel_net
BACKUP_DIR=$backup_dir
RESTORE_TEST_PASSWORD=$restore_pw
FARM_DISCORD_WEBHOOK_URL=
POS_DISCORD_WEBHOOK_URL=
DISCORD_DAILY_SUMMARY_TIME=
EOF
chmod 600 .env.deploy
)
~~~

ตัวอย่างใช้ path ที่ไม่มีช่องว่าง; หากมีช่องว่างหรืออักขระพิเศษ ให้แก้ไฟล์ตาม syntax dotenv/Compose ตรวจว่ารหัสผ่านใน DB URL ตรงกับ role และ secret ของสองแอปต่างกัน ตั้งค่า HTTPS origin โดยไม่มี path ต่อท้าย เก็บไฟล์นอก Git และจัดสำรอง secret แยกอย่างจำกัดสิทธิ์

อีกวิธีคือ copy .env.deploy.example เป็น .env.deploy แล้วกรอกค่าสมบูรณ์เอง อย่าเปลี่ยนรหัสผ่านที่ใช้แล้วในไฟล์อย่างเดียว เพราะ role ภายในฐานข้อมูลถูกสร้างตอน initialize volume ว่าง

<!-- pagebreak -->

## C1. Build Image บน Mini PC (วิธีแนะนำ)

เริ่มจาก root ของ repo และใช้ project name เดิมทุกครั้ง เพื่อให้ Compose ใช้ named volume เดียวกัน อย่า export ค่าฐานข้อมูลหรือ auth ของ environment อื่นค้างไว้ใน shell

~~~sh
cd /volume1/docker/KindleCloverApp

dc() {
  docker compose -p kindle-clover-prod \
    --env-file .env.deploy -f compose.deploy.yaml "$@"
}

dc config --quiet
dc build migrate farm-app pos-app
~~~

dc เป็น shell function สำหรับ session นี้ เมื่อต้องเปิด terminal ใหม่ ให้ประกาศอีกครั้ง คำสั่ง config --quiet ตรวจ config โดยไม่แสดง environment ที่มี secret

~~~sh
docker image inspect --format '{{.Os}}/{{.Architecture}}' \
  kindle-clover-migration:prod kindle-clover-farm:prod \
  kindle-clover-pos:prod
~~~

ผลควรเป็น linux/amd64 ทั้งสามตัว หาก build ล้มเหลว ให้ตรวจ BuildKit, พื้นที่ว่าง, npm registry และ log ของขั้นที่ล้มเหลว ก่อนเริ่ม migration

### เริ่มบริการ

~~~sh
dc up -d --wait farm-app pos-app
dc ps -a
dc logs --tail=80 migrate
~~~

ถ้า Compose รุ่นที่ใช้ยังไม่สนับสนุน --wait ให้ใช้ dc up -d farm-app pos-app แล้วตรวจ dc ps -a จนสุขภาพพร้อม

| Service | สถานะที่ต้องการ |
|---|---|
| postgres | Up (healthy) |
| migrate | Exited (0) และ migration/grant สำเร็จ |
| farm-app / pos-app | Up (healthy) |

รุ่นนี้มี 7 migrations; การพบ migrate Exited (0) เป็นสถานะสำเร็จของ one-shot job หาก migrate ล้มเหลว ให้หยุดและตรวจ log ก่อนเปิดใช้งาน

ยืนยันจำนวน migration ที่เสร็จจาก PostgreSQL ภายในเครื่องโดยใช้ terminal ผู้ดูแล

~~~sh
dc exec -T postgres psql -X -U kindle_admin -d kindle_clover \
  -c "SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;"
~~~

สำหรับ revision อ้างอิง ค่าที่ต้องการคือ 7 และในสถานะ ps ไม่ควรมี host port mapping ของ PostgreSQL

[Docker Compose config](https://docs.docker.com/reference/cli/docker/compose/config/) · [Docker Compose up](https://docs.docker.com/reference/cli/docker/compose/up/) · [Environment variable precedence](https://docs.docker.com/compose/how-tos/environment-variables/envvars-precedence/)

<!-- pagebreak -->

## C2. ทางเลือก Build AMD64 จาก Mac

หาก Mini PC ใช้เวลา build นานหรือมีข้อจำกัด BuildKit สามารถ build จาก Mac แล้วนำ image archive ไป load บน Server ได้ Source ทั้งฝั่ง build และ Server ต้องเป็น release เดียวกัน

### บน Mac ที่ checkout revision ที่ตรวจแล้ว

~~~sh
docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target migration \
  -t kindle-clover-migration:prod .

docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target app --build-arg APP=farm \
  -t kindle-clover-farm:prod .

docker buildx build --platform linux/amd64 --load \
  -f docker/Dockerfile --target app --build-arg APP=pos \
  -t kindle-clover-pos:prod .

docker image inspect --format '{{.Os}}/{{.Architecture}}' \
  kindle-clover-migration:prod kindle-clover-farm:prod \
  kindle-clover-pos:prod

docker image save -o /path/to/kindle-clover-amd64.tar \
  kindle-clover-migration:prod kindle-clover-farm:prod \
  kindle-clover-pos:prod
shasum -a 256 /path/to/kindle-clover-amd64.tar
~~~

แทน /path/to ด้วย directory ที่มีอยู่จริง โอนเฉพาะ image tar และค่า hash ไปยัง Server พร้อม source revision เดียวกัน Image ไม่มีฐานข้อมูลจริงหรือ .env.deploy เพราะ .dockerignore ของ repo ตัดไฟล์ environment ออกจาก build context

### บน Mini PC

~~~sh
sha256sum /path/to/kindle-clover-amd64.tar
docker image load -i /path/to/kindle-clover-amd64.tar
dc config --quiet
dc up -d --no-build --wait farm-app pos-app
dc ps -a
~~~

เปรียบเทียบ hash กับค่าจาก Mac ก่อน load และตรวจ image architecture อีกครั้ง Compose จะใช้อิมเมจที่โหลดไว้ ส่วน PostgreSQL ใช้ image postgres:17-alpine ตามสถาปัตยกรรมของเครื่อง

[Buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [Image save](https://docs.docker.com/reference/cli/docker/image/save/) · [Image load](https://docs.docker.com/reference/cli/docker/image/load/)

<!-- pagebreak -->

## D1. Cloudflare Tunnel, Access และ HTTPS

ใช้ tunnel เดิมที่ทำงานอยู่บน Mini PC หลังสองแอป healthy แล้ว สร้าง Access application ก่อนเพิ่ม published application route สำหรับ hostname ของแต่ละแอป

| Public hostname ตัวอย่าง | Service URL ภายใน Docker |
|---|---|
| farm.example.com | http://farm-app:3000 |
| pos.example.com | http://pos-app:3000 |

เลือกประเภท HTTP สำหรับ local service ที่รัน HTTP อยู่ใน Docker และ HTTPS สำหรับผู้ใช้ผ่าน Cloudflare ชื่อ public hostname ต้องตรงกับ FARM_AUTH_URL และ POS_AUTH_URL ที่ตั้งไว้ก่อนเริ่ม container

### จำกัดการเข้าถึงก่อนเปิดให้ผู้ใช้

1. ใน Cloudflare dashboard → Zero Trust → Access controls → Applications เลือกสร้าง self-hosted application เพิ่ม public hostname ของแต่ละแอป แล้วกำหนด Allow policy เฉพาะผู้ใช้หรือกลุ่มที่ได้รับอนุญาตตาม identity provider ที่องค์กรตั้งไว้
2. สำหรับ tunnel ที่จัดการผ่าน dashboard ไป Networking → Tunnels → เลือก tunnel เดิม → Routes → Add route → Published application กรอก hostname และ service URL ตามตาราง เปิด Protect with Access สำหรับ hostname ที่ต้องการให้ cloudflared ตรวจ Access token ด้วย แล้วทดสอบบัญชีที่อนุญาตและบัญชีที่ไม่อยู่ใน policy
3. หลังผ่าน Access แล้ว ยังต้อง Login บัญชีของ Kindle Clover ตามปกติ Cloudflare Access ช่วยจำกัดการเข้าถึงด้านหน้า ส่วนบัญชีแอปใช้บันทึกผู้ทำรายการ
4. ตรวจ Cache Rules/Page Rules เดิมของ domain ให้เคารพ Cache-Control ของ origin สำหรับหน้าส่วนตัว API และ CSV หลีกเลี่ยงกฎ Cache Everything ที่ override no-store
5. ไม่เปิดพอร์ต Farm/POS หรือ PostgreSQL ภายนอกเพื่อ bypass tunnel และไม่สร้าง route ไปยังฐานข้อมูล

### ตรวจผลผ่าน browser

- เปิด https://farm.example.com และ https://pos.example.com (ใช้ domain จริง) ผ่าน Access แล้วเห็นหน้า Login
- ตรวจ /api/health ของแต่ละ domain หลังผ่าน Access ควรได้ {"status":"ok"}; หาก Access ขวาง curl จาก shell ให้ตรวจผ่าน browser ที่ได้รับอนุญาต
- ทดสอบ Login/Logout, Secure session cookie, การปฏิเสธ API ที่ไม่มี session และการปฏิเสธ cross-origin write

[Cloudflare published applications](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/) · [ตั้ง route ผ่าน Dashboard](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) · [Cloudflare Access self-hosted apps](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/)

<!-- pagebreak -->

## E1. สร้างบัญชีและเตรียมข้อมูลจริง

ระบบไม่มีหน้าสมัครบัญชี ให้ผู้ดูแลสร้างบัญชีด้วย CLI ผ่าน migration container ที่มีสิทธิ์จัดการบัญชี รันจาก terminal แบบ interactive โดยใช้คำสั่ง dc จากหน้า C1 และใช้ stty ซ่อนการพิมพ์รหัสผ่าน

~~~sh
(
set -eu
printf 'Email: '; IFS= read -r account_email
printf 'Display name: '; IFS= read -r account_name
printf 'Role (OWNER/MEMBER): '; IFS= read -r account_role
printf 'Password: '
saved_tty=$(stty -g)
trap 'stty "$saved_tty"' EXIT
trap 'exit 130' HUP INT TERM
stty -echo
IFS= read -r account_password
stty "$saved_tty"
printf '\n'
printf '%s\n%s\n%s\n%s' \
  "$account_email" "$account_name" "$account_role" "$account_password" |
  dc run --rm --no-deps -T migrate \
    npm run auth:provision -- provision
unset account_email account_name account_role account_password
)
~~~

CLI ต้องรับข้อมูล 4 บรรทัดโดยไม่มีบรรทัดว่างต่อท้าย รหัสผ่านอย่างน้อย 12 ตัวอักษร ใช้รหัสผ่านเฉพาะแต่ละบัญชี ไม่แชร์บัญชีระหว่างคน

สำหรับบัญชีเดิมที่ต้องเปลี่ยนรหัสผ่านหรือเปิดใช้งาน ใช้คำสั่งเดียวกันและแทน provision ด้วย provision --replace; session เดิมจะถูกยกเลิก ปิดบัญชีได้ด้วย

~~~sh
read -r account_email
printf '%s' "$account_email" |
  dc run --rm --no-deps -T migrate \
    npm run auth:provision -- disable
unset account_email
~~~

### เตรียมข้อมูลตั้งต้น

- ฐานใหม่: เพิ่มสายพันธุ์, แปลง, หมวดสินค้า, SKU, ช่องทางขาย และยอดรับเข้าสินค้าจริงผ่านหน้าเว็บตามคู่มือผู้ใช้
- หากมีข้อมูลธุรกิจจริงใน environment เดิม: ตรวจแหล่งข้อมูลและ migration history เลือกวิธีนำเข้า/กู้ข้อมูลในฐานแยกก่อน แล้วตรวจบัญชี ต้นทุน ประวัติ และยอดคงเหลือ ผู้ดูแลตัดสินใจอนุมัติข้อมูลที่จะนำเข้า
- ไม่ใช้ DEMO_SEED=true, fixture account หรือ archive จาก Mac เป็นข้อมูลจริง ไม่ยกบัญชีหรือ secret จาก development ไป production

<!-- pagebreak -->

## E2. Acceptance test และเปิดใช้งาน

ทำ workflow เขียนข้อมูลทดสอบใน staging ที่แยกจากฐานจริง ก่อนเปิดให้ผู้ใช้จริง สำหรับฐาน production ใหม่ให้ตรวจด้วยข้อมูลตั้งต้นที่ได้รับอนุมัติและธุรกรรมจริงแรกของกิจการ หลีกเลี่ยงการสร้างบิลหรือผลผลิตทดสอบที่ปะปนในประวัติจริง

| การตรวจ | ผลที่ต้องการ |
|---|---|
| บัญชี | Login/Logout ทั้ง Farm/POS, session แยก, บัญชีปิดใช้งานเข้าไม่ได้ |
| Farm | สร้างรอบปลูก บันทึกต้นทุน เก็บเกี่ยว และปิดรอบถูกต้อง |
| Transfer | โอน 2 kg @ 15 บาท = 30 บาท; คำขอซ้ำไม่เพิ่มสต๊อก |
| POS | รับสินค้า ขาย ตรวจเงินทอน ยกเลิกบิล ต้นทุนและคงเหลือตรง |
| Bakery | สูตร เบิกวัตถุดิบ รับผลผลิตดี บรรจุกล่อง และประวัติครบ |
| Reports | วันที่ตามเวลาไทย ยอดรวม/กำไร CSV และ cache headers ถูกต้อง |
| iPhone | Safari เพิ่มไปยังหน้าจอโฮมได้; Login และทำรายการออนไลน์ได้ |
| Backup | สร้าง archive ด้วย role อ่านอย่างเดียว กู้คืนในฐานแยกผ่าน |

### เปิด Discord worker หลังตรวจรายการจริงเรียบร้อย

แก้ .env.deploy ด้วย webhook ของแต่ละแอปที่ต้องการและเวลาไทย เช่น DISCORD_DAILY_SUMMARY_TIME=08:00 รายงานสรุปใช้ข้อมูลวันก่อนหน้า เว้นค่าเวลาเป็นค่าว่างหากยังไม่ใช้สรุปรายวัน

~~~sh
dc config --quiet
dc --profile notifications up -d worker
dc --profile notifications ps
dc --profile notifications logs --tail=50 worker
~~~

ให้ทดสอบด้วยช่อง Discord ที่ได้รับอนุญาตและรายการที่ตั้งใจให้แจ้งเท่านั้น หาก worker ไม่ได้เปิดใช้งาน webhook หรือ Access ยังไม่ผ่าน อย่าเปิดรับผู้ใช้จริงก่อนตรวจส่วนนั้นที่จำเป็นต่อธุรกิจ

**Go-live:** ผู้ดูแลกิจการรับรอง workflow, ผู้ใช้และสิทธิ์, การเข้าถึง, backup test และแผนรับมือเหตุขัดข้อง จากนั้นบันทึกวันเปิดใช้และ release SHA ที่ใช้จริง

<!-- pagebreak -->

## F1. Backup และ Restore Test

backup ใช้ PostgreSQL custom archive ผ่าน role kindle_backup แบบอ่านอย่างเดียว สคริปต์สร้างไฟล์ชั่วคราว ตรวจรายการใน archive และย้ายเป็นไฟล์ .dump เมื่อสำเร็จ

~~~sh
dc --profile ops run --rm backup
~~~

ตรวจชื่อไฟล์ ขนาด วันที่ และเก็บสำเนาอีกแห่งนอกเครื่อง กำหนดความถี่ตามจำนวนข้อมูลที่ยอมสูญเสียได้ (RPO) เช่น backup ทุกวันมีช่วงสูญเสียได้ถึงหนึ่งวันหากไม่มี backup ระหว่างวัน และวัดเวลาที่ใช้กู้คืนจริง (RTO)

### ตั้ง DSM Task Scheduler

ไปที่ Control Panel → Task Scheduler → Create → Scheduled Task → User-defined script เลือกบัญชีที่ได้รับอนุญาตให้ใช้ Docker และเข้าถึง project/backup folder ตั้งตารางเวลา เช่น ทุกคืนช่วงปิดงาน

~~~sh
set -eu
cd /volume1/docker/KindleCloverApp
docker compose -p kindle-clover-prod \
  --env-file .env.deploy -f compose.deploy.yaml \
  --profile ops run --rm backup
~~~

รันทดลองจาก Task Scheduler หนึ่งครั้ง ตรวจ exit status และไฟล์ที่ได้ ตั้งแจ้งเตือนข้อผิดพลาด หลีกเลี่ยง script ลบ backup เก่าจนกว่าจะมีนโยบายเก็บรักษาและสำเนานอกเครื่องที่ยืนยันได้

### ทดสอบกู้คืนเป็นระยะ

~~~sh
# แทนด้วยชื่อไฟล์จริงจากผลลัพธ์ backup
dc --profile restore run --rm restore-test \
  kindle-clover-YYYYMMDDTHHMMSSZ-XXXXXX.dump
# หลังบันทึกผลทดสอบเสร็จ
dc --profile restore stop restore-db
~~~

Restore test ใช้ฐาน tmpfs และ network แยกจาก production ตรวจพื้นที่ RAM สำหรับ archive ที่เติบโตใหญ่ขึ้น รุ่นอ้างอิงคาดหวัง 7 completed migrations และ 30 ตารางธุรกิจ/ระบบใน schema shared/farm/pos รวม migration history เป็น 31 ตาราง ตรวจจำนวนแถว/ธุรกรรมสำคัญด้วยก่อนเชื่อมั่นไฟล์ backup

[PostgreSQL 17 pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html) · [DSM Task Scheduler](https://kb.synology.com/index.php/en-eu/DSM/help/DSM/AdminCenter/system_taskscheduler?version=7)

<!-- pagebreak -->

## F2. อัปเกรด Production รุ่นต่อไป

วาง maintenance window แจ้งผู้ใช้ก่อนหยุดเขียน และเตรียม release ใหม่บนเครื่องพัฒนาให้ผ่านเกณฑ์ A1/A2 บันทึก SHA และ image IDs ของรุ่นเดิมพร้อม archive ที่ตรงกับรุ่นนั้น

~~~sh
git rev-parse HEAD
docker image inspect --format '{{.Id}}' \
  kindle-clover-migration:prod kindle-clover-farm:prod \
  kindle-clover-pos:prod
# เก็บ tag ของ image เดิมก่อน build ทับ tag :prod
old_release=$(git rev-parse --short HEAD)
for image in migration farm pos; do
  docker image tag "kindle-clover-$image:prod" \
    "kindle-clover-$image:rollback-$old_release"
done
~~~

### หยุดการเขียนและสำรองฐานเดิม

~~~sh
# หยุด worker หากเปิดใช้งาน และหยุดสองแอป
dc --profile notifications stop worker
dc stop farm-app pos-app
dc --profile ops run --rm backup
# รันทดสอบ restore ด้วย archive ที่เพิ่งสร้างตามหน้า F1
~~~

ตรวจ archive และผล restore ก่อนเปลี่ยนรุ่น เก็บ volume เดิมไว้ ถ้า backup ไม่ผ่าน ให้แก้ปัญหาก่อนทำ migration

~~~sh
git status --short
git fetch origin main
# เลือก commit SHA ที่ผ่านการทดสอบไว้จริง
git checkout --detach NEW_RELEASE_SHA
dc config --quiet
dc build migrate farm-app pos-app
dc up -d --wait farm-app pos-app
dc ps -a
dc logs --tail=80 migrate
~~~

แทน NEW_RELEASE_SHA ก่อนคัดลอกคำสั่ง ตรวจ migration, health, login, รายงาน และสต๊อก เปิด worker เมื่อผ่านการตรวจแล้ว ถ้าเกิดปัญหาที่จำเป็นต้องย้อน revision ให้พิจารณาความเข้ากันได้ของฐานข้อมูลก่อนสลับ image หาก schema เปลี่ยนหรือข้อมูลมีความเสี่ยง ใช้ขั้นตอนกู้คืนในหน้า F3 แล้วประเมินรายการที่เกิดขึ้นหลัง backup ก่อนสลับกลับ

<!-- pagebreak -->

## F3. กู้คืนจริงเมื่อฐานข้อมูลเสียหาย

การกู้คืนจริงเป็นคนละงานกับ restore-test ซึ่งเป็นฐานชั่วคราว ให้ผู้ดูแลประเมินเหตุและกำหนด maintenance window หยุด worker และแอปที่เขียนข้อมูลก่อน เลือก backup ที่ตรวจสอบแล้วและ revision ที่ตรงกับ backup ประเมินรายการที่เกิดหลังเวลาสำรอง (อาจต้องกระทบยอดหรือบันทึกชดเชย)

### สร้าง recovery project แยก

ตัวอย่างนี้ใช้ชื่อ project ใหม่และ volume ใหม่ ใช้ .env.deploy ที่มีรหัสตรงกับฐาน recovery เลือก source checkout ที่ตรงกับ revision ของ archive และ build image รุ่นนั้นก่อน เริ่มเฉพาะ postgres เพื่อให้ init roles แต่ยังไม่รัน migration หรือแอป ตรวจว่าไม่มี recovery project/volume ชื่อนี้ที่เก็บข้อมูลอยู่แล้ว เลือกชื่อใหม่หากมีอยู่

~~~sh
rec() {
  docker compose -p kindle-clover-recovery \
    --env-file .env.deploy -f compose.deploy.yaml "$@"
}
# ใช้ checkout ตรง revision ที่บันทึกไว้กับ archive
# แทน BACKUP_RELEASE_SHA ก่อนรัน
git checkout --detach BACKUP_RELEASE_SHA
rec build migrate farm-app pos-app
rec up -d --wait postgres
rec exec -T postgres sh -c '
  PGPASSWORD="$MIGRATOR_PASSWORD" psql -X -At \
    -v ON_ERROR_STOP=1 -h 127.0.0.1 -U kindle_migrator \
    -d kindle_clover -c \
    "SELECT count(*) FROM information_schema.schemata
     WHERE schema_name IN ('"'"'shared'"'"','"'"'farm'"'"','"'"'pos'"'"')"
'
~~~

ค่าต้องเป็น 0 สำหรับฐานว่างจริง ถ้าไม่ใช่ หยุดตรวจปลายทางก่อน restore

~~~sh
archive=/volumeUSB1/usbshare/kindle-backups/ACTUAL.dump
test -r "$archive" || { echo 'Archive not found'; exit 1; }

rec exec -T postgres sh -c '
  PGPASSWORD="$MIGRATOR_PASSWORD" pg_restore \
    -h 127.0.0.1 -U kindle_migrator -d kindle_clover \
    --exit-on-error --single-transaction \
    --no-owner --no-privileges
' < "$archive"
# ใช้ source และ migration image ตรง revision ของ archive
rec run --rm --no-deps migrate
~~~

แทน ACTUAL.dump ด้วยชื่อที่เลือกจริง การ restore ใช้สิทธิ์ migrator เป็น owner ของ object ที่กู้คืน และ migration job กำหนดสิทธิ์ runtime รวมถึง revoke public execute ซ้ำ

ตรวจ migration history, จำนวนแถว, ยอดสต๊อก/ต้นทุน และสิทธิ์ทุก role ก่อน cutover เมื่อแอปต้นทางหยุดและผู้ดูแลอนุมัติแล้ว จึงเปิด recovery Farm/POS ด้วย rec up -d --wait farm-app pos-app และตรวจ HTTPS/login หากใช้ recovery ต่อเป็นฐานหลัก ให้ปรับ Task Scheduler และคำสั่ง deploy ให้ใช้ project ใหม่นี้โดยสม่ำเสมอ เก็บ volume เดิมและ archive จนกว่าจะยืนยันการกู้คืนและกระทบยอดครบ

[PostgreSQL 17 pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)

<!-- pagebreak -->

## F4. ดูแลระบบและวิเคราะห์ปัญหา

ตรวจสุขภาพบริการ ทรัพยากร พื้นที่ backup และผล worker ตามรอบที่ตกลงกับผู้ดูแล

~~~sh
dc ps -a
dc logs --tail=100 postgres migrate farm-app pos-app
dc --profile notifications logs --tail=50 worker
docker stats --no-stream
df -h
~~~

ตรวจผลผ่าน DSM Container Manager ได้ด้วย หลีกเลี่ยงส่ง log ที่อาจมีข้อมูลจริงหรือเปิด docker inspect แบบเต็มของ container ที่มี secret ให้บุคคลอื่น

| อาการ | แนวทางตรวจ |
|---|---|
| Build ไม่ผ่าน | ตรวจ architecture, BuildKit, พื้นที่, registry, dependency lockfile; แก้บน release checkout แล้วทดสอบใหม่ |
| migrate Exited 1 | ตรวจ log และ DB role/URL, migration history; ห้าม reset ฐานจริงหรือแก้ migration ที่ apply แล้วโดยไม่วางแผน |
| App ไม่ healthy | ตรวจ log, auth URL/secret และการเชื่อม PostgreSQL ตรวจว่า migration เสร็จก่อน |
| Cloudflare 502 | ตรวจ tunnel/container network, service name และ port 3000, health ของแอป |
| Login หรือ 403 | ตรวจตรงกันของ HTTPS origin, Access policy, session และเวลาของเครื่อง |
| Backup ล้มเหลว | ตรวจ mount ของ storage, สิทธิ์ backup role, พื้นที่ว่างและ exit status อย่าถือว่า archive เก่าคือ backup ล่าสุด |
| Worker ไม่ส่ง | ตรวจ webhook, เวลาไทยและ profile notifications; ตรวจสถานะ UNKNOWN ก่อนตัดสินใจส่งซ้ำ |

### บันทึกก่อนเปิดใช้งานจริง

- Release SHA / image IDs / จำนวน migrations และผล health checks
- Domain จริง / Cloudflare Access policy / ผู้ดูแลบัญชีและสิทธิ์
- ผลทดสอบ workflow กับ iPhone จริงและ Discord หากใช้งาน
- ชื่อ archive ที่ตรวจแล้ว / เวลาสำรอง / ผล restore / RPO และ RTO ที่ยอมรับได้

**หมายเหตุการดำเนินงาน:** คู่มือนี้อ้างอิงโค้ดและผลทดสอบในเครื่องพัฒนา ไม่มีการติดตั้งหรือเปลี่ยนค่า server จริงในการจัดทำคู่มือ ผู้ดูแลต้องตรวจค่าเครื่องจริงและตัดสินใจเปิดใช้ระบบ

<!-- pagebreak -->

## เอกสารอ้างอิงและไฟล์ในโครงการ

คู่มือนี้เขียนตามโค้ดจริงของ Kindle Clover snapshot 0e0f17a และตรวจเทียบเอกสารผลิตภัณฑ์ ณ วันที่ 23 ธันวาคม 2569 ใช้ลิงก์ต่อไปนี้เมื่อต้องตรวจรายละเอียดรุ่นหรือหน้าจอที่เปลี่ยนแปลง

### ภายใน Repository

- [README — Development และ Auth](../README.md)
- [Docker deployment และ backup/restore](../docker/README.md)
- [compose.deploy.yaml](../compose.deploy.yaml)
- [.env.deploy.example](../.env.deploy.example)
- [chapter.md — ผลทดสอบและข้อจำกัด](../chapter.md)
- [คู่มือการใช้งาน Farm และ POS (PDF)](Kindle-Clover-User-Manual-TH.pdf)

### เอกสารทางการ

- [Docker: Use Compose in production](https://docs.docker.com/compose/how-tos/production/)
- [Docker: Compose networking](https://docs.docker.com/compose/how-tos/networking/) · [config](https://docs.docker.com/reference/cli/docker/compose/config/) · [up](https://docs.docker.com/reference/cli/docker/compose/up/)
- [Docker: Environment variables precedence](https://docs.docker.com/compose/how-tos/environment-variables/envvars-precedence/)
- [Docker: Buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [Image save](https://docs.docker.com/reference/cli/docker/image/save/) · [Image load](https://docs.docker.com/reference/cli/docker/image/load/)
- [Next.js: Production checklist](https://nextjs.org/docs/app/guides/production-checklist)
- [Prisma ORM v7: Deploy database changes](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate) · [migrate deploy](https://www.prisma.io/docs/cli/v7/migrate/deploy)
- [PostgreSQL 17: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
- [Cloudflare: Published applications](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/) · [Access self-hosted application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/)
- [Synology: Container Manager Project](https://kb.synology.com/en-global/DSM/help/ContainerManager/docker_project) · [Task Scheduler](https://kb.synology.com/index.php/en-eu/DSM/help/DSM/AdminCenter/system_taskscheduler?version=7)

**ผลทดสอบอ้างอิง:** Docker ARM64/AMD64, upgrade 4 → 7 migrations, clean install AMD64, backup/restore 31 tables และ runtime roles ผ่านบนชุดทดสอบ Mac; เอกสารนี้ใช้เตรียมการทดสอบเครื่องจริงตามขั้นตอนข้างต้น

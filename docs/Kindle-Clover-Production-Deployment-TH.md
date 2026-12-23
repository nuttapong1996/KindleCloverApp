# คู่มือเตรียมโค้ดสู่ Production และ Deploy จริง

**Kindle Clover Farm & POS — Build บน Mac / Deploy บน Mini PC**

รุ่นอ้างอิงสำหรับคู่มือนี้ 0e0f17a (23 ธันวาคม 2569) · PostgreSQL 17 · Node.js 22 · Next.js 16 · Docker Compose

เป้าหมายคือเปลี่ยนจากระบบ MVP ที่ผ่านการทดสอบในเครื่องพัฒนาเป็นระบบใช้งานจริงบน Mini PC Intel i5-6500T, RAM 16 GB, HDD 1 TB และ Xpenology ที่มี Cloudflare Tunnel อยู่แล้ว

## เส้นทางการนำระบบขึ้นใช้งาน

| ขั้น | สถานที่ | ผลที่ต้องการ | หน้า |
|---|---|---|---|
| A | Mac / เครื่องพัฒนา | ตรวจโค้ดและทดสอบ release ที่เลือก | 2–3 |
| B | Mac | เข้าใจระบบและ Build Release Bundle สำหรับ AMD64 | 4–5 |
| C | Mini PC | รับไฟล์ release → เตรียม runtime → โหลด images → deploy | 6–11 |
| D | Cloudflare | ตั้ง HTTPS hostnames และ Access | 12 |
| E | Mini PC / iPhone | ตรวจบัญชี สิทธิ์ ธุรกรรม และเปิดใช้ | 13–14 |
| F | หลังเปิดใช้ | Backup/restore ตรวจสุขภาพระบบ และอัปเกรด | 15–18 |

> **สถานะปัจจุบัน:** รุ่นล่าสุดผ่าน automated tests 69/69, Docker ARM64/AMD64, migration 7 รายการ และ backup/restore ข้ามสถาปัตยกรรมตรงกันครบ 31 ตารางในชุดทดสอบบน Mac แล้ว ยังต้องตรวจเครื่อง Mini PC จริง, HTTPS domain, iPhone จริง และ Discord webhook จริงก่อนเปิดบริการ

**รูปแบบการปล่อยรุ่น:** Mac สร้าง Farm, POS, migration เป็น linux/amd64 พร้อมรวม PostgreSQL image และไฟล์ deploy เป็น release bundle เดียว ส่งผ่าน LAN ไป Mini PC โหลดด้วย Docker แล้วเลือก deploy ผ่าน Terminal หรือ Portainer Docker Standalone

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
| postgres / kindle-clover-postgres:<SHA> | PostgreSQL 17, persistent named volume |
| migrate / kindle-clover-migration:<SHA> | schema migration, grant-runtime, CLI บัญชี |
| farm-app / kindle-clover-farm:<SHA> | Farm production standalone |
| pos-app / kindle-clover-pos:<SHA> | POS production standalone |
| worker / migration image | Discord worker (profile notifications) |
| backup / PostgreSQL image | archive ผ่าน read-only role (profile ops) |
| restore-db + restore-test | ทดสอบกู้คืนบน tmpfs แยก (profile restore) |

### โครงสร้างไฟล์ที่ใช้จริง

- Mac: compose.deploy.yaml, docker/Dockerfile และ docker/prepare-release.sh ใช้สร้าง release bundle
- Mini PC: compose.release.yaml (สร้างจาก compose.deploy.yaml) ระบุ image ตาม release SHA และ pull_policy: never
- Mini PC: docker/init-production.sh, backup.sh, restore-test.sh สำหรับ bind mounts บน host
- Migration, grant-runtime.sql และโค้ดแอปอยู่ใน image ที่สร้างจาก Mac

อ่านเพิ่มเติม [Docker Compose ใน production](https://docs.docker.com/compose/how-tos/production/) · [Networking in Compose](https://docs.docker.com/compose/how-tos/networking/)

<!-- pagebreak -->

## B2. Build และสร้าง Release Bundle บน Mac

เปิด Docker Desktop รุ่นที่รองรับ Buildx และ Docker Engine API 1.49 ขึ้นไป (ตรวจจาก docker version) ใช้ Python 3.9 ขึ้นไป และ checkout commit ที่ผ่าน A1/A2 รวมถึงสคริปต์ prepare-release.sh ลงใน Git แล้ว

~~~sh
git status --short
git rev-parse HEAD
docker version
docker buildx version
docker buildx inspect --bootstrap
python3 --version
sh docker/prepare-release.sh
~~~

สคริปต์ทำงานบน Mac โดยอัตโนมัติ

1. Build migration, farm และ pos ด้วย docker buildx build --platform linux/amd64 --load
2. ดึง PostgreSQL 17 image สำหรับ AMD64 แล้วติด tag ของ release เดียวกัน
3. กำหนด tag ของทั้ง 4 images เป็น full commit SHA และตรวจสถาปัตยกรรม
4. สร้าง compose.release.yaml จาก compose.deploy.yaml โดยใช้ image ที่มีอยู่ (pull_policy: never) กำหนด bind mount จาก RELEASE_ROOT และคง network, profile, migration และ volume เดิม
5. Export ทั้ง 4 images เป็น tar พร้อมไฟล์ config และสคริปต์ที่ Mini PC ต้องใช้ ตรวจความครบด้วย SHA256SUMS

### ไฟล์ที่ได้รับ

~~~sh
release=$(git rev-parse HEAD)
ls -lah "$HOME/Dev/kindle-releases/$release"
~~~

Bundle อยู่ที่ ~/Dev/kindle-releases/<full-commit-SHA>/ มีไฟล์ครบตาม C1 ภายในมี release-sha.txt ซึ่งเป็นไฟล์ข้อความที่สคริปต์สร้างให้ มี full Git commit SHA ของ image รุ่นนี้อยู่หนึ่งบรรทัด เก็บไฟล์ไว้ใน bundle เพื่อใช้ตรวจสอบตอนโหลด image ใน C4

ตัวสคริปต์จะไม่เขียนทับ release ที่สร้างเสร็จแล้ว เก็บ archive เดิมไว้สำหรับ rollback/recovery

เมื่อสร้าง bundle สำเร็จแล้ว ให้สร้างโฟลเดอร์และโอนไฟล์ไป Mini PC ตาม C1 ก่อน จากนั้นเตรียม network/backup ใน C2 สร้าง .env.deploy ใน C3 และโหลด image ใน C4

[Buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [Image save](https://docs.docker.com/reference/cli/docker/image/save/)

<!-- pagebreak -->

## C1. สร้างโฟลเดอร์และโอนไฟล์ Release

ทำขั้นนี้ก่อน C2–C6 โดยใช้ bundle ที่สร้างสำเร็จบน Mac ใน B2

### 1. บน Mini PC ตรวจ Docker และสร้างโฟลเดอร์

เข้าสู่ SSH/Terminal ด้วยบัญชีที่ได้รับอนุญาตให้ใช้ Docker ตรวจว่าระบบเป็น x86_64/amd64 มี Compose v2 และพื้นที่เพียงพอ

~~~sh
uname -m
docker version
docker compose version
command -v openssl
command -v sha256sum
df -h
mkdir -p /volume1/docker/KindleCloverApp
mkdir -p /volume1/docker/kindle-releases
~~~

### 2. บน Mac โอนโฟลเดอร์ Release ทั้งชุด

ใช้ DSM File Station, SFTP หรือ SCP โอนไป /volume1/docker/kindle-releases/ รวมไฟล์ซ่อน .env.deploy.example ด้วย

~~~sh
# บน Mac ใน root ของ release checkout
release=$(git rev-parse HEAD)
scp -r "$HOME/Dev/kindle-releases/$release" \
  username@mini-pc.local:/volume1/docker/kindle-releases/
~~~

แทน username และ mini-pc.local ด้วยค่าจริง

### 3. บน Mini PC ตรวจว่าได้รับไฟล์ครบ

~~~text
/volume1/docker/
  KindleCloverApp/       # โฟลเดอร์ config ที่เพิ่งสร้าง
  kindle-releases/
    <full-commit-SHA>/   # โฟลเดอร์ที่โอนจาก Mac
      kindle-clover-amd64.tar
      compose.release.yaml
      release-sha.txt
      SHA256SUMS
      .env.deploy.example
      docker/
        init-production.sh
        backup.sh
        restore-test.sh
~~~

ตรวจไฟล์ใน File Station หรือใช้ ls -la ในโฟลเดอร์ SHA และ docker/ ภายใน ไฟล์ใน bundle มาจาก Mac ทั้งหมด เมื่อครบแล้วไป C2 จากนั้นสร้าง .env.deploy ใน C3 และสร้าง current-release หลัง deploy ผ่าน C5/C6

<!-- pagebreak -->

## C2. เตรียม Runtime Network และพื้นที่ Backup

เมื่อมีไฟล์ release ครบตาม C1 แล้ว ให้เตรียม network และ backup ก่อนสร้าง .env.deploy ใน C3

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

ใน Portainer ตรวจหรือสร้าง bridge network ได้จาก Networks และเชื่อม cloudflared ที่ Containers → container เดิม → Connected networks หากใช้ Terminal ให้ใช้คำสั่ง connect เฉพาะ container ที่ยังไม่ได้เชื่อม ตรวจจาก docker network inspect หลังดำเนินการ ไม่ต้องเชื่อม cloudflared เข้ากับ internal database network หลีกเลี่ยงการให้หลาย stack ที่มีชื่อ service farm-app/pos-app ซ้ำกันอยู่บน network เดียวกับ tunnel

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

## C3. กำหนด Environment สำหรับ Runtime

หลัง C1 และ C2 เสร็จ บน Mini PC ใช้ชุดคำสั่งนี้สร้างไฟล์ /volume1/docker/KindleCloverApp/.env.deploy เพื่อใช้ทั้ง Terminal และ Portainer ตั้ง domain, network และ backup path จริงก่อนรัน

~~~sh
(
set -eu
cd /volume1/docker/KindleCloverApp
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
RELEASE_ROOT=/volume1/docker/kindle-releases
BACKUP_DIR=$backup_dir
RESTORE_TEST_PASSWORD=$restore_pw
FARM_DISCORD_WEBHOOK_URL=
POS_DISCORD_WEBHOOK_URL=
DISCORD_DAILY_SUMMARY_TIME=
EOF
chmod 600 .env.deploy
)
~~~

RELEASE_ROOT ต้องตรงกับตำแหน่ง bundle บน Mini PC ทั้งสองวิธี หากมี .env.deploy เดิม ให้เพิ่ม RELEASE_ROOT โดยคงรหัสผ่านเดิม ตรวจไฟล์ด้วย ls -la /volume1/docker/KindleCloverApp แล้วไป C4

<!-- pagebreak -->

## C4. ตรวจไฟล์ให้ครบและ Load Image

ก่อนโหลด image ให้ตรวจผลจาก C1–C3 บน Mini PC

| รายการ | ขั้นที่ทำ |
|---|---|
| โฟลเดอร์และ Release Bundle จาก Mac | C1 |
| Docker network ของ Cloudflare และพื้นที่ backup | C2 |
| ไฟล์ /volume1/docker/KindleCloverApp/.env.deploy | C3 |

เมื่อครบแล้ว โครงสร้างก่อน Deploy ครั้งแรกจะเป็นดังนี้

~~~text
/volume1/docker/
  KindleCloverApp/
    .env.deploy
  kindle-releases/
    <full-commit-SHA>/
      kindle-clover-amd64.tar
      compose.release.yaml
      release-sha.txt
      SHA256SUMS
      .env.deploy.example
      docker/                 # สคริปต์ 3 ไฟล์ตาม C1
~~~

### บน Mini PC ตรวจสอบและ load

เลือกโฟลเดอร์ release ที่โอนมาจาก Mac ชื่อโฟลเดอร์คือ full commit SHA ให้คัดลอกชื่อนั้นมาแทน FULL_COMMIT_SHA ในคำสั่งด้านล่าง ตัวแปร release จะเก็บ SHA นี้ไว้เพื่อใช้ร่วมกันทั้ง Terminal และ Portainer

~~~sh
cd /volume1/docker/KindleCloverApp
release=FULL_COMMIT_SHA
(
set -e
test -f .env.deploy
cd "/volume1/docker/kindle-releases/$release"
sha256sum -c SHA256SUMS
test "$(cat release-sha.txt)" = "$release"
docker image load -i kindle-clover-amd64.tar
for image in migration farm pos postgres; do
  test "$(docker image inspect --format '{{.Os}}/{{.Architecture}}' \
    "kindle-clover-$image:$release")" = linux/amd64
done
)
~~~

คำสั่ง cat release-sha.txt ภายในชุดตรวจสอบจะอ่าน SHA จากไฟล์ใน bundle เพื่อเทียบกับชื่อโฟลเดอร์ หาก checksum, SHA หรือ architecture ไม่ผ่าน ให้หยุดก่อน deploy

เมื่อโหลดครบแล้ว ให้เลือก deploy ตาม C5 (Terminal) หรือ C6 (Portainer) หลังเปิดใช้งานสำเร็จจึงสร้างไฟล์ current-release ใน KindleCloverApp

[Docker Image load](https://docs.docker.com/reference/cli/docker/image/load/)

<!-- pagebreak -->

## C5. Deploy ผ่าน Terminal

หลังเตรียม runtime ตาม C1–C3 และโหลด image สำเร็จตาม C4 แล้ว ให้ใช้งาน Terminal ในโฟลเดอร์ /volume1/docker/KindleCloverApp โดยคงตัวแปร release เป็น SHA ของ bundle ที่เพิ่งโหลด

### เริ่มบริการผ่าน Docker Compose

~~~sh
dc() {
  docker compose -p kindle-clover-prod \
    --env-file .env.deploy \
    -f "/volume1/docker/kindle-releases/$release/compose.release.yaml" "$@"
}
dc config --quiet
dc up -d --no-build --pull never --wait farm-app pos-app
dc ps -a
dc logs --tail=80 migrate
dc exec -T postgres psql -X -U kindle_admin -d kindle_clover \
  -c "SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;"
~~~

postgres และสองแอปต้อง Up (healthy) ส่วน migrate ต้อง Exited (0) รุ่นอ้างอิงต้องมี 7 migrations ถ้า Compose ไม่รองรับ --wait ให้ตัดเฉพาะ --wait แล้วตรวจสถานะจนพร้อม

### สร้างไฟล์ current-release หลัง Deploy สำเร็จ

release-sha.txt และ current-release เป็นไฟล์ข้อความที่อยู่คนละตำแหน่ง มีความหมายดังนี้

| ชื่อไฟล์ | ความหมาย |
|---|---|
| release-sha.txt | SHA ประจำ Release Bundle สร้างโดย Mac ตั้งแต่ Build |
| current-release | SHA ของรุ่นที่ Mini PC เปิดใช้งานสำเร็จแล้ว ใช้โดยคำสั่งดูแลระบบและ Task Scheduler |

เมื่อ postgres, migration และแอปผ่านการตรวจแล้ว ให้รันคำสั่งต่อไปนี้บน Mini PC โดยใช้ตัวแปร release จาก C4 หากเปิด Terminal ใหม่ให้กำหนด release เป็น full commit SHA เดียวกันก่อน คำสั่งจะคัดลอกไฟล์ release-sha.txt ของ bundle ที่เพิ่ง deploy ไปเป็นไฟล์ชื่อ current-release ในโฟลเดอร์ KindleCloverApp

~~~sh
cd /volume1/docker/KindleCloverApp && \
  test ! -d current-release && \
  cp "/volume1/docker/kindle-releases/$release/release-sha.txt" current-release && \
  cat current-release
~~~

ผลของ cat คือ SHA หนึ่งบรรทัดตรงกับชื่อโฟลเดอร์ release ทั้งสองไฟล์จึงมีเนื้อหาเหมือนกันในขณะนี้ ไฟล์ต้นฉบับ release-sha.txt ยังอยู่ในโฟลเดอร์ bundle บน Mini PC และ Mac ตามเดิม หากเคยสร้างโฟลเดอร์ชื่อ current-release ให้ย้ายโฟลเดอร์นั้นออกก่อนรันคำสั่ง

### เมื่อเปิด Terminal ใหม่ หรือหลังรีบูต

~~~sh
cd /volume1/docker/KindleCloverApp
release=$(cat current-release)
# ประกาศ dc function ด้านบนอีกครั้งก่อนใช้งาน
~~~

[Compose up](https://docs.docker.com/reference/cli/docker/compose/up/)

<!-- pagebreak -->

## C6. Deploy ผ่าน Portainer (Docker Standalone)

ใช้ขั้นตอนตรวจและ load ใน C4 ก่อนเริ่ม เปิด Portainer ที่เชื่อมกับ Docker Standalone engine เดียวกับ Terminal หากใช้ Terminal สร้าง stack แล้ว ให้เลือก stack เดิมใน Portainer เพื่อดู containers, logs และ health

### สร้าง Stack จาก Release ที่โอนมา

1. เปิด Portainer เลือก environment ของ Mini PC แล้วเข้า Images ตรวจว่ามีทั้ง migration, farm, pos และ postgres พร้อม tag เป็น SHA ของ release
2. ไปที่ Stacks → Add stack ตั้งชื่อ kindle-clover-prod เลือก Web editor แล้ววางเนื้อหา compose.release.yaml จาก bundle บน Mac หรือเลือก Upload เพื่ออัปโหลดไฟล์เดียวกัน (ไฟล์เป็น JSON ซึ่ง Compose อ่านเป็น YAML ได้)
3. ใน Environment variables เลือก Load variables from .env file แล้วนำเข้า .env.deploy ที่สร้างใน C3 ผ่านการโอนไฟล์แบบปลอดภัย หรือกรอกค่าเดียวกันทีละรายการ ตรวจ RELEASE_ROOT, network และ BACKUP_DIR ให้ตรงกับ path บน Mini PC
4. ตรวจว่า compose มี pull_policy: never และ image tag ตรงกับ SHA ที่ load แล้ว หากมีตัวเลือก Re-pull image ให้ปิด
5. กด Deploy the stack แล้วเปิดหน้า stack ตรวจสถานะ postgres, migration, farm-app และ pos-app ตาม C5

### ตรวจหลัง Deploy (Terminal)

ประกาศ dc function จาก C5 โดยใช้ SHA เดียวกับที่อัปโหลดใน Portainer แล้วรัน

~~~sh
dc ps -a
dc logs --tail=80 migrate
dc exec -T postgres psql -X -U kindle_admin -d kindle_clover \
  -c "SELECT count(*) FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;"
~~~

รุ่นอ้างอิงต้องมี 7 migrations และไม่มี host port mapping ของ PostgreSQL เมื่อผ่านแล้ว ให้รันชุดคำสั่งในหัวข้อ “สร้างไฟล์ current-release หลัง Deploy สำเร็จ” จาก C5 บน Terminal โดยใช้ SHA ที่ deploy ผ่าน Portainer คำสั่งจะสร้างไฟล์ current-release ให้เหมือนกับวิธี Terminal ส่วน worker, backup และ restore-test เรียกด้วย profile ตามหน้าถัดไป

**การจัดการ:** เลือกช่องทางหลักในการ deploy หนึ่งช่องทาง Terminal หรือ Portainer สำหรับ stack เดิม งาน CLI เช่น provisioning และ backup ใช้ได้ทั้งสองวิธี หาก Portainer เป็นผู้สร้าง stack ให้อัปเดตผ่าน Editor ของ stack เดิมตาม F2

[Portainer — Add a new stack](https://docs.portainer.io/user/docker/stacks/add) · [Inspect or edit a stack](https://docs.portainer.io/user/docker/stacks/edit)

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

ระบบไม่มีหน้าสมัครบัญชี ให้ผู้ดูแลสร้างบัญชีด้วย CLI ผ่าน migration container ที่มีสิทธิ์จัดการบัญชี รันจาก terminal แบบ interactive โดยใช้คำสั่ง dc จากหน้า C5 และใช้ stty ซ่อนการพิมพ์รหัสผ่าน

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
dc --profile notifications up -d --no-build --pull never worker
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
release=$(cat current-release)
docker compose -p kindle-clover-prod \
  --env-file .env.deploy \
  -f "/volume1/docker/kindle-releases/$release/compose.release.yaml" \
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

บน Mac ตรวจ release ใหม่ตาม A1/A2 แล้วสร้าง bundle ตาม B2 และโอนไป Mini PC ตาม C1 ตรวจ SHA256 และ load ตาม C4 ก่อนเปิด maintenance window image แต่ละรุ่นมี tag ตาม commit จึงเก็บรุ่นเก่าไว้ได้พร้อมกัน

### หยุดการเขียนและสำรองฐานเดิม

บน Mini PC ใช้ current-release เดิมและ dc function จาก C5

~~~sh
cd /volume1/docker/KindleCloverApp
release=$(cat current-release)
dc --profile notifications stop worker
dc stop farm-app pos-app
dc --profile ops run --rm backup
# รันทดสอบ restore ด้วย archive ที่เพิ่งสร้างตาม F1
~~~

ตรวจ archive และผล restore เก็บ volume และ release bundle เดิมไว้ ก่อนเปลี่ยน release

### อัปเดตด้วยวิธีที่ใช้สร้าง stack เดิม

**Terminal:** ตั้ง release เป็น SHA ใหม่ที่โหลดแล้ว แล้วใช้ dc function เดิม

~~~sh
release=NEW_RELEASE_SHA
dc config --quiet
dc up -d --no-build --pull never --wait farm-app pos-app
dc ps -a
dc logs --tail=80 migrate
~~~

**Portainer:** เปิด Stacks → kindle-clover-prod → Editor วางเนื้อหา compose.release.yaml ของ SHA ใหม่ ตรวจ environment เดิมและปิด Re-pull image (ถ้ามี) กด Update the stack แล้วดู migration และ health ตั้งตัวแปร release ใน Terminal ให้ตรงกับ SHA ใหม่เพื่อตรวจด้วย dc

ตรวจ login, รายงาน, สต๊อก, migration และ health ทั้งสองแอป เมื่อผ่านแล้วจึงคัดลอก release-sha.txt ของรุ่นใหม่ไปทับไฟล์ current-release ตามวิธี C5 แล้วเปิด worker หากใช้งาน

~~~sh
cd /volume1/docker/KindleCloverApp && \
  test ! -d current-release && \
  cp "/volume1/docker/kindle-releases/$release/release-sha.txt" current-release && \
  cat current-release
~~~

เมื่อผลของ cat ตรงกับ SHA ใหม่ ให้เปิด worker หากใช้งานตาม E2

~~~sh
dc --profile notifications up -d --no-build --pull never worker
~~~

หากต้อง rollback ให้พิจารณาความเข้ากันได้ของ schema/data ก่อนสลับไป compose ของ SHA เก่าที่เก็บไว้ (ผ่านช่องทาง deploy เดิม) ถ้า migration เปลี่ยน schema และข้อมูลมีความเสี่ยง ให้กู้คืนตาม F3 แล้วกระทบยอดรายการที่เกิดหลัง backup

[Portainer — Inspect or edit a stack](https://docs.portainer.io/user/docker/stacks/edit)

<!-- pagebreak -->

## F3. กู้คืนจริงเมื่อฐานข้อมูลเสียหาย

การกู้คืนจริงเป็นคนละงานกับ restore-test ซึ่งเป็นฐานชั่วคราว ให้ผู้ดูแลประเมินเหตุและกำหนด maintenance window หยุด worker และแอปที่เขียนข้อมูลก่อน เลือก backup ที่ตรวจสอบแล้วและ revision ที่ตรงกับ backup ประเมินรายการที่เกิดหลังเวลาสำรอง (อาจต้องกระทบยอดหรือบันทึกชดเชย)

### สร้าง recovery project แยก

ตัวอย่างนี้ใช้ชื่อ project ใหม่และ volume ใหม่ ใช้ .env.deploy ที่มีรหัสตรงกับฐาน recovery เลือก release bundle ที่ตรงกับ revision ของ backup และโหลด image ที่สร้างจาก Mac ตาม C4 เริ่มเฉพาะ postgres เพื่อให้ init roles แต่ยังไม่รัน migration หรือแอป ตรวจว่าไม่มี recovery project/volume ชื่อนี้ที่เก็บข้อมูลอยู่แล้ว เลือกชื่อใหม่หากมีอยู่

~~~sh
cd /volume1/docker/KindleCloverApp
release=BACKUP_RELEASE_SHA
rec() {
  docker compose -p kindle-clover-recovery \
    --env-file .env.deploy \
    -f "/volume1/docker/kindle-releases/$release/compose.release.yaml" "$@"
}
~~~

แทน BACKUP_RELEASE_SHA ด้วย SHA ที่บันทึกคู่กับ backup ตรวจและ load bundle ตาม C4 ก่อนดำเนินการต่อ

~~~sh
rec up -d --no-build --pull never --wait postgres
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
# migration image ต้องตรงกับ SHA ของ backup
rec run --rm --no-deps migrate
~~~

แทน ACTUAL.dump ด้วยชื่อที่เลือกจริง การ restore ใช้สิทธิ์ migrator เป็น owner ของ object ที่กู้คืน และ migration job กำหนดสิทธิ์ runtime รวมถึง revoke public execute ซ้ำ

ตรวจ migration history, จำนวนแถว, ยอดสต๊อก/ต้นทุน และสิทธิ์ทุก role ก่อน cutover เมื่อแอปต้นทางหยุดและผู้ดูแลอนุมัติแล้ว จึงเปิด recovery Farm/POS ด้วย rec up -d --no-build --pull never --wait farm-app pos-app และตรวจ HTTPS/login หากใช้ recovery ต่อเป็นฐานหลัก ให้ปรับ Task Scheduler และคำสั่ง deploy ให้ใช้ project ใหม่นี้โดยสม่ำเสมอ เก็บ volume เดิมและ archive จนกว่าจะยืนยันการกู้คืนและกระทบยอดครบ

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

ตรวจผลผ่าน Portainer ใน Stacks, Containers, Logs และ Images ได้ด้วย หลีกเลี่ยงส่ง log ที่อาจมีข้อมูลจริงหรือเปิด docker inspect แบบเต็มของ container ที่มี secret ให้บุคคลอื่น

| อาการ | แนวทางตรวจ |
|---|---|
| Build/load ไม่ผ่าน | บน Mac ตรวจ Buildx, AMD64, พื้นที่และ dependency; บน Mini PC ตรวจ SHA256, release SHA และพื้นที่ก่อน load ซ้ำ |
| migrate Exited 1 | ตรวจ log และ DB role/URL, migration history; ห้าม reset ฐานจริงหรือแก้ migration ที่ apply แล้วโดยไม่วางแผน |
| App ไม่ healthy | ตรวจ log, auth URL/secret และการเชื่อม PostgreSQL ตรวจว่า migration เสร็จก่อน |
| Cloudflare 502 | ตรวจ tunnel/container network, service name และ port 3000, health ของแอป |
| Login หรือ 403 | ตรวจตรงกันของ HTTPS origin, Access policy, session และเวลาของเครื่อง |
| Backup ล้มเหลว | ตรวจ mount ของ storage, สิทธิ์ backup role, พื้นที่ว่างและ exit status อย่าถือว่า archive เก่าคือ backup ล่าสุด |
| Worker ไม่ส่ง | ตรวจ webhook, เวลาไทยและ profile notifications; ตรวจสถานะ UNKNOWN ก่อนตัดสินใจส่งซ้ำ |

### บันทึกก่อนเปิดใช้งานจริง

- Release SHA / archive SHA256 / image IDs / จำนวน migrations และผล health checks
- Domain จริง / Cloudflare Access policy / ผู้ดูแลบัญชีและสิทธิ์
- ผลทดสอบ workflow กับ iPhone จริงและ Discord หากใช้งาน
- ชื่อ archive ที่ตรวจแล้ว / เวลาสำรอง / ผล restore / RPO และ RTO ที่ยอมรับได้

**หมายเหตุการดำเนินงาน:** ตรวจ image-only Compose ของ production และ recovery บน Mac แล้ว การสร้าง archive ครบชุดและ deploy ผ่าน Portainer บน Mini PC จริงยังต้องทดสอบในวัน release

<!-- pagebreak -->

## เอกสารอ้างอิงและไฟล์ในโครงการ

คู่มือนี้อ้างอิงฟีเจอร์และผลทดสอบของ Kindle Clover snapshot 0e0f17a พร้อมสคริปต์ prepare-release.sh ฉบับปรับปรุง และตรวจเทียบเอกสารผลิตภัณฑ์ ณ วันที่ 23 ธันวาคม 2569 ใช้ลิงก์ต่อไปนี้เมื่อต้องตรวจรายละเอียดรุ่นหรือหน้าจอที่เปลี่ยนแปลง

### ภายใน Repository

- [README — Development และ Auth](../README.md)
- [Docker deployment และ backup/restore](../docker/README.md)
- [compose.deploy.yaml](../compose.deploy.yaml)
- [docker/prepare-release.sh](../docker/prepare-release.sh) — สร้างชุด release บน Mac
- [.env.deploy.example](../.env.deploy.example)
- [chapter.md — ผลทดสอบและข้อจำกัด](../chapter.md)
- [คู่มือการใช้งาน Farm และ POS (PDF)](Kindle-Clover-User-Manual-TH.pdf)

### เอกสารทางการ

- [Docker: Use Compose in production](https://docs.docker.com/compose/how-tos/production/)
- [Docker: Compose networking](https://docs.docker.com/compose/how-tos/networking/) · [config](https://docs.docker.com/reference/cli/docker/compose/config/) · [up](https://docs.docker.com/reference/cli/docker/compose/up/)
- [Docker: Environment variables precedence](https://docs.docker.com/compose/how-tos/environment-variables/envvars-precedence/)
- [Portainer: Add a new stack](https://docs.portainer.io/user/docker/stacks/add) · [Inspect or edit a stack](https://docs.portainer.io/user/docker/stacks/edit)
- [Docker: Buildx build](https://docs.docker.com/reference/cli/docker/buildx/build/) · [Image save](https://docs.docker.com/reference/cli/docker/image/save/) · [Image load](https://docs.docker.com/reference/cli/docker/image/load/)
- [Next.js: Production checklist](https://nextjs.org/docs/app/guides/production-checklist)
- [Prisma ORM v7: Deploy database changes](https://www.prisma.io/docs/orm/v7/prisma-client/deployment/deploy-database-changes-with-prisma-migrate) · [migrate deploy](https://www.prisma.io/docs/cli/v7/migrate/deploy)
- [PostgreSQL 17: pg_dump](https://www.postgresql.org/docs/17/app-pgdump.html) · [pg_restore](https://www.postgresql.org/docs/17/app-pgrestore.html)
- [Cloudflare: Published applications](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/routing-to-tunnel/) · [Access self-hosted application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) · [Origin Cache Control](https://developers.cloudflare.com/cache/concepts/cache-control/)
- [Synology: Container Manager Project](https://kb.synology.com/en-global/DSM/help/ContainerManager/docker_project) · [Task Scheduler](https://kb.synology.com/index.php/en-eu/DSM/help/DSM/AdminCenter/system_taskscheduler?version=7)

**ผลทดสอบอ้างอิง:** Docker ARM64/AMD64, upgrade 4 → 7 migrations, clean install AMD64, backup/restore 31 tables และ runtime roles ผ่านบนชุดทดสอบ Mac; เอกสารนี้ใช้เตรียมการทดสอบเครื่องจริงตามขั้นตอนข้างต้น

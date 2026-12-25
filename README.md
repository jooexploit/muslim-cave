<div align="center">

<img src="docs/assets/cover.png" alt="Muslim Cave — كهف المسلم" width="100%" />

<br />

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/web/public/brand/logo-horizontal-on-dark.png" />
  <img src="apps/web/public/brand/logo-horizontal-on-light.png" alt="Muslim Cave logo" width="340" />
</picture>

# Muslim Cave — كهف المسلم

### One place. Every meaningful Islamic listen.

منصة استماع إسلامية صوتية متكاملة — تلاوات، محاضرات، بودكاست، أذكار، رقية، أناشيد، وراديو مباشر، في مكان واحد هادئ من غير تشتيت.

*An audio-first Islamic streaming PWA: Quran recitations, lectures, podcasts, series, adhkar, ruqyah, nasheeds and live radio — in one calm place.*

<br />

[![CI](https://github.com/jooexploit/muslim-cave/actions/workflows/ci.yml/badge.svg)](https://github.com/jooexploit/muslim-cave/actions/workflows/ci.yml)
[![GitHub stars](https://img.shields.io/github/stars/jooexploit/muslim-cave?style=flat&color=1ED760)](https://github.com/jooexploit/muslim-cave/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/jooexploit/muslim-cave?color=1ED760)](https://github.com/jooexploit/muslim-cave/commits/main)
[![License](https://img.shields.io/badge/license-all%20rights%20reserved-121212)](LICENSE)

![Next.js](https://img.shields.io/badge/Next.js-000000?logo=nextdotjs&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-E0234E?logo=nestjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-FF4438?logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

**[دليل التشغيل](RUNNING.md)** · **[الأمان](SECURITY.md)** · **[المساهمة](CONTRIBUTING.md)** · **[الإبلاغ عن مشكلة](https://github.com/jooexploit/muslim-cave/issues)**

</div>

---

## 📑 المحتويات

- [📸 لقطات من التطبيق](#screenshots)
- [✨ المميزات](#features)
- [🛠️ التقنيات](#tech-stack)
- [🚀 التشغيل السريع](#quick-start)
- [🏗️ المعمارية والخدمات](#architecture)
- [⚙️ الإعدادات](#configuration)
- [💻 التطوير المحلي](#development)
- [🎧 Music-Free](#music-free)
- [📁 هيكل المشروع](#structure)
- [🩹 حل المشاكل](#troubleshooting)
- [🔒 الحماية والمساهمة والترخيص](#license)

---

<a id="screenshots"></a>

## 📸 لقطات من التطبيق / Screenshots

<div align="center">
  <img src="docs/assets/screenshots/desktop-home.png" alt="الصفحة الرئيسية — Home" width="100%" />
  <br />
  <sub><b>الصفحة الرئيسية</b> — تلاوة مميزة وتصنيفات الاستماع · <i>Home</i></sub>
</div>

<br />

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/desktop-explore.png" alt="الاستكشاف — Explore" width="100%" />
      <br /><sub><b>الاستكشاف</b> · <i>Explore</i></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/desktop-surahs.png" alt="فهرس السور — Surah Index" width="100%" />
      <br /><sub><b>فهرس السور الـ114</b> · <i>Surah Index</i></sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/desktop-music-free.png" alt="Music-Free — إزالة الموسيقى" width="100%" />
      <br /><sub><b>Music-Free</b> — إزالة الموسيقى (بدعوة فقط) · <i>Invite-only</i></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/assets/screenshots/desktop-library.png" alt="المكتبة — Library" width="100%" />
      <br /><sub><b>المكتبة</b> — المفضلة وقوائم التشغيل · <i>Library</i></sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/mobile-home.png" alt="الرئيسية على الموبايل" width="100%" />
      <br /><sub><b>الرئيسية</b> · <i>Mobile Home</i></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/mobile-explore.png" alt="الاستكشاف على الموبايل" width="100%" />
      <br /><sub><b>الاستكشاف</b> · <i>Mobile Explore</i></sub>
    </td>
    <td align="center" width="33%">
      <img src="docs/assets/screenshots/mobile-surahs.png" alt="فهرس السور على الموبايل" width="100%" />
      <br /><sub><b>فهرس السور</b> · <i>Mobile Surahs</i></sub>
    </td>
  </tr>
</table>

---

<a id="features"></a>

## ✨ المميزات / Features

| | الميزة | الوصف |
| --- | --- | --- |
| 📖 | **تلاوات القرآن الكريم** | تصفح بالسورة (114 سورة) والقارئ والرواية، مع بحث بالعربي والإنجليزي |
| 🎙️ | **محاضرات وبودكاست وسلاسل** | دروس ومواعظ وسلاسل قرآنية صوتية منظمة بالتصنيفات |
| 🤲 | **أذكار وأدعية ورقية** | أذكار صوتية ورقية شرعية للاستماع اليومي |
| 🕊️ | **أناشيد إسلامية** | أناشيد مختارة في قسم مستقل |
| 📻 | **راديو مباشر** | إذاعات إسلامية مباشرة، منها إذاعة القرآن الكريم من القاهرة |
| 🎧 | **Music-Free** | إزالة الموسيقى وفصل الأصوات بالذكاء الاصطناعي من الملفات والروابط — بدعوة فقط |
| ▶️ | **مشغّل ثابت** | مشغّل صوت يفضل شغال وانت بتتنقل بين الصفحات |
| ❤️ | **مكتبتك الشخصية** | مفضلة، قوائم تشغيل، متابعة استماع، وحفظ للاستماع دون اتصال |
| 👤 | **استماع كضيف + تيليجرام** | اسمع فورًا من غير حساب، أو سجّل دخولك بتيليجرام |
| 🛡️ | **لوحة تحكم آمنة** | Admin CMS لإدارة المحتوى، محمية بمصادقة ثنائية TOTP |
| 📱 | **PWA** | تجربة تطبيق على الموبايل والديسكتوب من المتصفح مباشرة |

---

<a id="tech-stack"></a>

## 🛠️ التقنيات / Tech Stack

| الطبقة | التقنية |
| --- | --- |
| الواجهة | Next.js (App Router, Standalone) + React + Tailwind CSS — PWA |
| الـ API | NestJS + Prisma ORM |
| قاعدة البيانات | PostgreSQL 16 |
| الطوابير والحالة | Redis 7 + BullMQ |
| عامل Music-Free | NestJS Worker + Python + audio-separator + PyTorch (CPU) |
| التخزين | Docker volumes محليًا، أو MinIO (S3-compatible) اختياريًا |
| البوابة | Nginx (Reverse Proxy + كاش + هيدرز حماية) |
| إدارة الحزم | pnpm Workspaces (Monorepo) + TypeScript |
| التشغيل | Docker Compose — أمر واحد `./run.sh` |

---

<a id="quick-start"></a>

## 🚀 التشغيل السريع (أمر واحد)

المتطلبات: [Docker](https://docs.docker.com/get-docker/) مع إضافة Compose.

```bash
git clone https://github.com/jooexploit/muslim-cave.git
cd muslim-cave
./run.sh
```

> لو صلاحية التنفيذ ضاعت لأي سبب: `bash run.sh` بيشتغل زيها بالظبط.
> شرح التشغيل خطوة بخطوة موجود في **[RUNNING.md](RUNNING.md)**، وده الملف اللي ترجعله لو عايز تشغّل المشروع من الصفر.

السكريبت هيعمل الآتي لوحده:

1. يتأكد إن Docker وCompose موجودين وشغالين.
2. لو مفيش ملف `.env`، هيعمله من `.env.example` ويولّد أسرار قوية عشوائية
   (باسوردات وJWT وAdmin API key) من غير ما يطبعها. لو `.env` موجود، مش هيلمسه.
3. يبني ويشغّل كل الخدمات: `docker compose up --build -d`.
4. يستنى لحد ما الموقع يرد، ويطبع اللينكات.

بعد ما يخلص:

| الحاجة | اللينك |
| --- | --- |
| الموقع | http://localhost:8080 |
| فحص الـ API | http://localhost:8080/api/health |
| لوحة التحكم | http://localhost:8080/admin |

> البورت الافتراضي 8080 (متغيّر `HTTP_PORT` في `.env`) عشان ما تحتاجش صلاحيات
> root لبورت 80. أول بناء ممكن ياخد وقت طويل لأنه بينزّل صور Docker واعتماديات
> عامل Music-Free (PyTorch CPU + audio-separator).

أوامر يومية:

```bash
docker compose ps            # حالة الخدمات
docker compose logs -f       # اللوجز مباشرة
docker compose down          # إيقاف (البيانات بتفضل في الـ volumes)
make run                     # نفس ./run.sh
make logs / make ps / make stop
```

---

<a id="architecture"></a>

## 🏗️ المعمارية والخدمات

المشروع Monorepo بـ pnpm وTypeScript، وبيشتغل كله بـ Docker Compose:

| الخدمة | التقنية | الدور | البورت |
| --- | --- | --- | --- |
| `nginx` | Nginx 1.25 | بوابة الدخول الوحيدة (Reverse Proxy + كاش + هيدرز حماية) | `${HTTP_PORT:-80}` → 80 |
| `web` | Next.js (Standalone) | واجهة الموقع والـ PWA | 3000 (داخلي) |
| `api` | NestJS + Prisma | الـ API (بريفيكس `/api`) | 4000 (داخلي) |
| `worker` | NestJS + Python | معالجة Music-Free وفصل الأصوات | — |
| `migrator` | Prisma | تشغيل الـ migrations مرة واحدة عند الإقلاع | — |
| `postgres` | PostgreSQL 16 | قاعدة البيانات | `127.0.0.1:${POSTGRES_PORT:-5432}` |
| `redis` | Redis 7 | طوابير BullMQ والحالة | `127.0.0.1:${REDIS_PORT:-6379}` |
| `minio` *(اختياري)* | MinIO | تخزين S3-compatible — بيشتغل بس بـ `--profile minio` | كونسول `127.0.0.1:9001` |

التخزين الافتراضي محلي على Docker volumes (`audio_storage` و`model_cache`
و`images_storage`)، وقاعدة البيانات وRedis على volumes برضه، فالبيانات بتفضل
بعد `docker compose down` (وتمسح بس بـ `docker compose down -v`).

---

<a id="configuration"></a>

## ⚙️ الإعدادات (`.env`)

انسخ القالب وعدّله، أو سيب `./run.sh` يعمله:

```bash
cp .env.example .env
```

أهم المتغيرات:

| المتغير | مطلوب؟ | الشرح |
| --- | --- | --- |
| `HTTP_PORT` / `HTTPS_PORT` | لا | بورتات Nginx على الجهاز (الافتراضي في القالب 8080/8443) |
| `APP_BASE_URL` | لا | لينك الموقع العام (لينكات المشاركة والتيليجرام) |
| `CORS_ORIGIN` | لا | Origins إضافية مسموحة للـ API |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | **أيوه** | بيانات PostgreSQL — Compose بيرفض يشتغل من غير باسورد |
| `REDIS_PASSWORD` | **أيوه** | باسورد Redis |
| `JWT_SECRET` | **أيوه** | سر توقيع توكنات تسجيل الدخول |
| `ADMIN_API_KEY` | **أيوه** | مفتاح حماية عمليات الأدمن الداخلية |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | مع MinIO بس | بيانات MinIO |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_BOT_USERNAME` / `TELEGRAM_WEBHOOK_SECRET` | لا | تسجيل الدخول بتيليجرام |
| `ADMIN_EMAIL` / `ADMIN_USERNAME` / `ADMIN_PASSWORD` / `ADMIN_TOTP_SECRET` | وقت الـ seed بس | إنشاء حساب السوبر أدمن الأول |

> ⚠️ ملف `.env` الحقيقي **ممنوع يترفع على Git** (موجود في `.gitignore`).
> القيم اللي في `.env.example` مجرد أمثلة، و`run.sh` بيستبدل الأسرار بقيم
> عشوائية قوية عند أول تشغيل.

---

<a id="development"></a>

## 💻 التطوير المحلي (من غير Docker للكود)

المتطلبات: Node.js 20 (فيه `.nvmrc`) وpnpm (الإصدار مثبّت في `package.json`).

```bash
corepack enable
pnpm install --frozen-lockfile

# قاعدة البيانات وRedis بس من Docker:
docker compose up -d postgres redis

# متغيرات التطوير للـ API (عدّل الباسورد حسب .env بتاعك):
export DATABASE_URL="postgresql://postgres:<password>@localhost:5432/muslim_cave?schema=public"
export REDIS_HOST=localhost REDIS_PORT=6379 REDIS_PASSWORD=<password>
export JWT_SECRET=<strong-random-secret>

pnpm --filter @muslim-cave/api prisma:generate
pnpm --filter @muslim-cave/api prisma:migrate:dev
pnpm dev          # بيشغّل الـ API والـ Web مع بعض
```

أوامر مفيدة:

```bash
pnpm typecheck    # فحص TypeScript لكل الباكدجات
pnpm lint         # ESLint
pnpm test         # اختبارات Jest (الـ API)
pnpm build        # بناء كل الباكدجات
```

### البيانات الأولية والأدمن

```bash
# Seed: تصنيفات ومحتوى أولي + سوبر أدمن
# (لازم ADMIN_EMAIL وADMIN_USERNAME وADMIN_PASSWORD وADMIN_TOTP_SECRET يكونوا متظبطين)
pnpm --filter @muslim-cave/api seed

# أو إنشاء أدمن يدويًا (بيولّد TOTP secret وأكواد استرجاع ويطبعهم مرة واحدة — احفظهم في مكان آمن):
pnpm --filter @muslim-cave/api admin:manage -- --create \
  --email you@example.com --username you --password '<strong-password>'
```

---

<a id="music-free"></a>

## 🎧 Music-Free (العامل)

خدمة `worker` مسؤولة عن فصل الأصوات وإزالة الموسيقى. الصورة بتاعتها بتثبّت
Python و`audio-separator` وPyTorch (CPU) وقت البناء، والموديلات بتتخزن في
volume اسمه `model_cache` فمش هتتنزّل كل مرة. الميزة نفسها Invite-only من
داخل التطبيق، وفيه حدود حجم ومدة وكوتا يومية قابلة للظبط بمتغيرات بيئة
(شوف القسم الاختياري في `.env.example` وكود `apps/api/src/music-free`).

---

<a id="structure"></a>

## 📁 هيكل المشروع

```text
muslim-cave/
├── apps/
│   ├── api/            # NestJS API + Prisma schema/migrations/seed + worker
│   └── web/            # Next.js PWA (الواجهة ولوحة التحكم)
├── packages/
│   └── types/          # أنواع TypeScript مشتركة
├── deploy/nginx/       # إعدادات Nginx
├── docs/assets/        # كفر وسكرينات الريدمي
├── Dockerfile          # بناء متعدد المراحل (api / worker / web / migrator)
├── docker-compose.yml  # كل الخدمات
├── run.sh              # تشغيل بأمر واحد
├── Makefile            # اختصارات (run / logs / ps / stop)
├── .env.example        # قالب الإعدادات (من غير أسرار حقيقية)
├── RUNNING.md          # دليل التشغيل المفصّل
├── SECURITY.md         # سياسة الحماية والإبلاغ عن الثغرات
└── CONTRIBUTING.md     # دليل المساهمة
```

> ملحوظة: الريبو فيه الكود بس. المكتبات (`node_modules`) وبيانات التشغيل
> (الصوتيات والموديلات وقواعد البيانات) مش مرفوعة — بتتولّد/تتنزّل وقت
> التثبيت والبناء والتشغيل.

---

<a id="troubleshooting"></a>

## 🩹 حل المشاكل بسرعة

- **`port is already allocated`**: البورت مستخدم. غيّر `HTTP_PORT` في `.env`
  (مثلًا 8081) وشغّل تاني.
- **Compose بيرفض يشتغل وبيطلب متغير**: ده مقصود للحماية — اتأكد إن
  `POSTGRES_PASSWORD` و`REDIS_PASSWORD` و`JWT_SECRET` و`ADMIN_API_KEY`
  موجودين في `.env` (أو امسح `.env` وسيب `./run.sh` يعمله من الأول —
  بس خلي بالك إن تغيير باسورد Postgres بعد أول تشغيل مش هيتطبق على
  الـ volume القديم).
- **الصفحة مش بتفتح**: شوف `docker compose ps` و`docker compose logs -f nginx api web`.
- **أول بناء بطيء جدًا**: طبيعي بسبب صورة الـ worker (PyTorch). البناء اللي
  بعده بيستخدم الكاش.
- تفاصيل أكتر في **[RUNNING.md](RUNNING.md)**.

---

<a id="license"></a>

## 🔒 الحماية والمساهمة والترخيص

- ثغرة أو مشكلة أمنية؟ شوف **[SECURITY.md](SECURITY.md)** وبلّغ بشكل خاص،
  ما تفتحش Issue عامة.
- عايز تساهم؟ شوف **[CONTRIBUTING.md](CONTRIBUTING.md)** و
  **[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)**.
- سجل التغييرات في **[CHANGELOG.md](CHANGELOG.md)**.
- الترخيص: **[LICENSE](LICENSE)** — كل الحقوق محفوظة لصاحب المشروع.

---

<div align="center">

<img src="apps/web/public/brand/symbol-green-badge.png" alt="Muslim Cave" width="72" />

**Muslim Cave — كهف المسلم**

*One place. Every meaningful Islamic listen.*

</div>

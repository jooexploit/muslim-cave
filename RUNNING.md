# دليل تشغيل Muslim Cave — خطوة بخطوة

الملف ده بيشرح إزاي تشغّل المشروع من الصفر لحد ما الموقع يفتح، وإزاي توقفه
وتحدّثه وتحل المشاكل الشائعة. نظرة عامة على المشروع موجودة في
[README.md](README.md).

## 1. المتطلبات

| الحاجة | ليه | ملحوظة |
| --- | --- | --- |
| Git | تنزيل الكود | |
| Docker Engine أو Docker Desktop | تشغيل كل الخدمات | لازم يكون شغال قبل ما تبدأ |
| إضافة Docker Compose | `docker compose` | بتيجي مع Docker Desktop، وعلى لينكس بتتثبت كإضافة |
| مساحة ديسك كافية | صور Docker + موديلات Music-Free | أول بناء بينزّل حاجات كتير (PyTorch CPU) |
| Node.js 20 + pnpm | للتطوير المحلي بس | مش مطلوبين لو هتشغّل بـ Docker بس |

اتأكد إن Docker شغال:

```bash
docker --version
docker compose version
docker info
```

## 2. تنزيل الكود

```bash
git clone git@github.com:jooexploit/muslim-cave.git
cd muslim-cave
```

## 3. التشغيل بأمر واحد (الطريقة الموصى بيها)

```bash
./run.sh
```

> لو ظهر `Permission denied`، شغّله بـ `bash run.sh`.

اللي بيحصل بالترتيب:

1. السكريبت يتأكد إن Docker وCompose موجودين والـ daemon شغال، ولو فيه مشكلة
   بيوقف ويقولك السبب.
2. لو مفيش `.env`: بيعمله من `.env.example` وبيولّد أسرار عشوائية قوية
   لـ `POSTGRES_PASSWORD` و`REDIS_PASSWORD` و`MINIO_ROOT_PASSWORD`
   و`JWT_SECRET` و`ADMIN_API_KEY` و`ADMIN_PASSWORD`، وبيخلي صلاحيات الملف
   `600`. الأسرار مش بتتطبع في التيرمينال.
   لو `.env` موجود أصلًا، السكريبت مش بيعدّل فيه أي حاجة.
3. `docker compose up --build -d` — بيبني الصور (أول مرة بس بتاخد وقت)
   ويشغّل: Postgres وRedis والـ migrator (بيطبّق migrations قاعدة البيانات
   وبيخرج) والـ API والـ worker والـ Web وNginx.
4. بيستنى لحد ما `http://localhost:8080/nginx-health` يرد، وبيعرض
   `docker compose ps` واللينكات.

النتيجة المفروض تكون:

```text
  Site:       http://localhost:8080
  API health: http://localhost:8080/api/health
  Admin:      http://localhost:8080/admin
```

البورت 8080 جاي من `HTTP_PORT` في `.env`. لو عايز بورت تاني (مثلًا 80 على
سيرفر)، عدّل `HTTP_PORT` و`APP_BASE_URL` في `.env` وشغّل `./run.sh` تاني.

## 4. التشغيل اليدوي (لو عايز تتحكم في كل خطوة)

```bash
cp .env.example .env
# عدّل .env وحط أسرار قوية حقيقية مكان قيم change-me-...
# توليد سر عشوائي: openssl rand -hex 32

docker compose up --build -d
docker compose ps
curl http://localhost:8080/api/health
```

> Compose متظبط يرفض الإقلاع لو الأسرار الأساسية ناقصة
> (`POSTGRES_PASSWORD` و`REDIS_PASSWORD` و`JWT_SECRET` و`ADMIN_API_KEY`) —
> ده مقصود عشان ما يشتغلش بباسوردات افتراضية ضعيفة.

### MinIO الاختياري

التخزين الافتراضي محلي على volumes. لو عايز MinIO (S3-compatible):

```bash
docker compose --profile minio up -d
# الكونسول: http://127.0.0.1:9001  (بيانات الدخول من MINIO_ROOT_USER / MINIO_ROOT_PASSWORD)
```

## 5. أول مرة: البيانات والأدمن

الـ migrations بتتطبق لوحدها عن طريق خدمة `migrator`. لكن المحتوى الأولي
وحساب الأدمن محتاجين خطوة يدوية واحدة من نسخة تطوير (Node + pnpm):

```bash
corepack enable
pnpm install --frozen-lockfile

export DATABASE_URL="postgresql://postgres:<POSTGRES_PASSWORD>@localhost:5432/muslim_cave?schema=public"
export ADMIN_EMAIL="you@example.com"
export ADMIN_USERNAME="you"
export ADMIN_PASSWORD="<strong-password>"
export ADMIN_TOTP_SECRET="<base32-secret>"   # سر TOTP للأدمن — احفظه في مدير كلمات مرور

pnpm --filter @muslim-cave/api seed
```

الـ seed بيعمل تصنيفات ومحتوى أولي وحساب سوبر أدمن، وبيطبع أكواد استرجاع
جديدة مرة واحدة — احفظها في مكان آمن.

بديل لإنشاء أدمن من غير seed كامل:

```bash
pnpm --filter @muslim-cave/api admin:manage -- --create \
  --email you@example.com --username you --password '<strong-password>'
```

الأداة بتولّد TOTP secret وأكواد استرجاع وبتطبعهم مرة واحدة. ضيف الـ TOTP
secret في تطبيق المصادقة بتاعك قبل ما تقفل التيرمينال.

بعد كده ادخل لوحة التحكم من http://localhost:8080/admin.

## 6. التطوير المحلي

```bash
# البنية التحتية بس من Docker:
docker compose up -d postgres redis

export DATABASE_URL="postgresql://postgres:<password>@localhost:5432/muslim_cave?schema=public"
export REDIS_HOST=localhost REDIS_PORT=6379 REDIS_PASSWORD=<password>
export JWT_SECRET=<dev-secret> ADMIN_API_KEY=<dev-key>

pnpm install --frozen-lockfile
pnpm --filter @muslim-cave/api prisma:generate
pnpm --filter @muslim-cave/api prisma:migrate:dev
pnpm dev
```

- الـ API بيشتغل على بورت 4000 (بريفيكس `/api`)، والـ Web على 3000 في وضع
  التطوير.
- فحوصات قبل أي Commit:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## 7. الإيقاف والتحديث والبيانات

```bash
docker compose down          # إيقاف — البيانات بتفضل في الـ volumes
docker compose down -v       # إيقاف + مسح كل البيانات (قاعدة البيانات والصوتيات والموديلات)
docker compose logs -f       # متابعة اللوجز
docker compose logs -f api worker   # لوجز خدمتين بس
docker compose ps            # حالة وصحة الخدمات
```

تحديث الكود:

```bash
git pull
./run.sh        # هيعيد البناء ويشغّل، والـ migrator هيطبّق أي migrations جديدة
```

البيانات اللي بتفضل بعد الإيقاف (Docker volumes): `muslim_cave_postgres_data`
و`mc_redis_data` و`mc_audio_storage` و`mc_model_cache` و`mc_images_storage`
(و`mc_minio_data` لو MinIO شغال).

## 8. مشاكل شائعة وحلها

### `port is already allocated`

بورت مستخدم على جهازك (غالبًا 8080 أو 5432 أو 6379). غيّر البورت المقابل في
`.env` (`HTTP_PORT` أو `POSTGRES_PORT` أو `REDIS_PORT`) وشغّل تاني.
بورتات Postgres وRedis مربوطة على `127.0.0.1` بس، فهي للفحص المحلي ومش
معروضة على الشبكة.

### Compose بيشتكي إن متغير ناقص

زي `Set POSTGRES_PASSWORD in .env`. معناها إن `.env` ناقص أو القيمة فاضية.
راجع `.env.example` وكمل الناقص، أو امسح `.env` وسيب `./run.sh` يعمله
(خلي بالك: لو قاعدة البيانات اتعملت قبل كده بباسورد قديم، الباسورد الجديد
مش هيتطبق على الـ volume الموجود — يا ترجع الباسورد القديم، يا تمسح الـ
volume بـ `docker compose down -v` وتبدأ من الصفر).

### الموقع مش بيفتح أو بيرد 502

```bash
docker compose ps
docker compose logs -f nginx web api
curl -v http://localhost:8080/nginx-health
curl -v http://localhost:8080/api/health
```

غالبًا خدمة لسه بتقوم (أول مرة) أو وقعت بسبب إعداد ناقص — اللوجز هتقول السبب.

### الـ worker بيبني ببطء أو بيستهلك مساحة كبيرة

طبيعي أول مرة: الصورة فيها Python وPyTorch (CPU) و`audio-separator`.
الموديلات نفسها بتتخزن في volume `mc_model_cache` فمش هتتنزّل مع كل إعادة
تشغيل. حدود الذاكرة والمعالج للخدمات متظبطة في `docker-compose.yml`.

### تسجيل دخول تيليجرام مش شغال

اتأكد إن `TELEGRAM_BOT_TOKEN` و`TELEGRAM_BOT_USERNAME` متظبطين في `.env`
وإن `APP_BASE_URL` هو اللينك العام الحقيقي للموقع، وبعدين أعد تشغيل الـ API:

```bash
docker compose up -d api
```

### نسيت باسورد الأدمن أو الـ TOTP

من نسخة تطوير متصلة بنفس قاعدة البيانات، أداة `admin:manage` تقدر تدير
حساب الأدمن (شوف القسم 5). ما تحطش باسوردات حقيقية في الكود أو في Git أبدًا.

## 9. ملحوظات حماية مهمة

- `.env` فيه أسرار حقيقية — ما يترفعش على Git وما يتشاركش. الريبو فيه
  `.env.example` بس بقيم وهمية.
- على سيرفر عام: خلّي `HTTP_PORT=80` وحط HTTPS قدام Nginx (شهادة وReverse
  Proxy) وحدّث `APP_BASE_URL` للينك النهائي.
- بلّغ عن أي ثغرة بشكل خاص حسب [SECURITY.md](SECURITY.md).

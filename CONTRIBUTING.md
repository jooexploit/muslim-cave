# Contributing — المساهمة في Muslim Cave

شكرًا لاهتمامك! المشروع خاص حاليًا، والمساهمات بتتم بدعوة/اتفاق مع صاحب
المشروع. الدليل ده بيشرح طريقة الشغل المتفق عليها.

## Setup

```bash
git clone git@github.com:jooexploit/muslim-cave.git
cd muslim-cave
./run.sh                 # تشغيل كامل بـ Docker
```

للتطوير المحلي (Node 20 + pnpm) شوف [RUNNING.md](RUNNING.md) قسم التطوير.

## Workflow

1. اعمل Branch من `main` باسم وصفي: `feat/...` أو `fix/...` أو `docs/...`.
2. اشتغل بتغييرات صغيرة ومركزة، وما تخلطش إصلاحات مش مرتبطة في نفس الـ PR.
3. قبل ما ترفع، شغّل الفحوصات:

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   pnpm build
   ```

4. افتح Pull Request واشرح: إيه اللي اتغير وليه، وإزاي اختبرته.
5. ما ترفعش أسرار أو ملف `.env` أو بيانات تشغيل (صوتيات/موديلات) أبدًا.

## Code style

- TypeScript في كل حتة، واتبع أسلوب الكود الموجود في نفس الملف/الموديول.
- إعدادات المحرر في `.editorconfig` (مسافتين، UTF-8، LF).
- أسماء واضحة، ودوال صغيرة، وتعليقات لما السبب مش واضح من الكود.
- أي تغيير في قاعدة البيانات لازم ييجي مع Prisma migration.
- أي متغير بيئة جديد لازم يتضاف لـ `.env.example` (بقيمة وهمية) ويتوثق في
  [README.md](README.md).

## Commit messages

استخدم صيغة قصيرة وواضحة، ويفضل Conventional Commits:

```text
feat(api): add radio station search filter
fix(web): keep player state on route change
docs: expand running guide
```

## Issues

استخدم قوالب الـ Issues الجاهزة (Bug report / Feature request). المشاكل
الأمنية ما تتفتحش كـ Issue عامة — شوف [SECURITY.md](SECURITY.md).

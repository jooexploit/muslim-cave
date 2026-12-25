# Security Policy — سياسة الحماية

## Reporting a vulnerability — الإبلاغ عن ثغرة

Please **do not** open a public issue for security problems.

Report privately through GitHub: **Security → Advisories → Report a vulnerability**
on this repository, so the maintainer can fix it before details are public.
If that is not available, contact the repository owner (@jooexploit) directly
through a private channel.

> Maintainer note: replace this line with a dedicated security contact email
> if you set one up.

Please include: what you found, where (file/endpoint), how to reproduce it, and
the impact you expect. We will acknowledge the report, investigate, and credit
you in the fix notes if you want.

من فضلك **ما تفتحش Issue عامة** لمشكلة أمنية. بلّغ بشكل خاص من تبويب
Security في الريبو (Report a vulnerability) أو تواصل مع صاحب المشروع مباشرة،
مع شرح المشكلة ومكانها وخطوات إعادة إنتاجها.

## Supported versions

| Version | Supported |
| --- | --- |
| `main` (latest) | ✅ |
| Older snapshots | ❌ |

## Secret handling rules

- Real secrets live only in `.env` (git-ignored) or a secret manager — never
  in code, commits, issues, or screenshots.
- `.env.example` contains placeholders only.
- `docker-compose.yml` refuses to start when core secrets
  (`POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `JWT_SECRET`, `ADMIN_API_KEY`)
  are missing, instead of falling back to weak defaults.
- `./run.sh` generates strong random secrets on first run and never prints them.
- If a secret is ever committed or shared, rotate it immediately — deleting
  the commit is not enough.
- Admin accounts are protected with password + TOTP MFA; recovery codes are
  generated per account and shown once. Store them in a password manager.

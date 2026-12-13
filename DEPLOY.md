# Запуск на Vercel

Сайт: React Router 7 (SSR) + Postgres. Локально база — PGlite у `.data/pg`, на Vercel — Supabase.

## 1. Supabase

1. Створіть проєкт на supabase.com (регіон Frankfurt, eu-central-1 — найближче до України).
2. **Connect → Transaction pooler** (порт 6543). Це `DATABASE_URL`.
   - Хост має бути `aws-…pooler.supabase.com`, а користувач `postgres.<id проєкту>`. Адреса `db.<id>.supabase.co` працює лише через IPv6, а Vercel його не підтримує.
   - Пароль без квадратних дужок з шаблону; `@`, `#`, `/`, `?` у паролі записуються як `%40`, `%23`, `%2F`, `%3F`.
3. **Project Settings → API**: `Project URL` — це `SUPABASE_URL`; **API Keys → Secret keys** (`sb_secret_…`, раніше `service_role`) — це `SUPABASE_SERVICE_ROLE_KEY`.

## 2. Перенести дані з комп'ютера

Зупиніть `npm run dev`, впишіть три змінні в `.env` і запустіть:

```sh
npm run db:push
```

Скрипт створить таблиці (міграції), перенесе товари, колекції, головну, історії, адмінів, заявки і завантажені фото (кошик `uploads` у Storage створиться сам).
Повторний запуск у заповнену базу зупиниться; `npm run db:push -- --force` замінить дані в Supabase локальними.

Після цього в `.env` поверніть `DATABASE_URL=` порожнім, щоб локальна розробка знову йшла з PGlite.

## 3. Vercel

1. **Add New → Project → Import** репозиторій з GitHub. Framework визначиться сам (React Router), налаштування збірки не чіпати.
2. **Environment Variables**:
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SITE_URL` — адреса сайту, напр. `https://new-dumka026.vercel.app` (для canonical і hreflang)
3. **Deploy**.

## Після деплою

- Адмінка: `/admin`. Вхід тими самими пошта/пароль, що й локально. Новий акаунт чи скидання пароля:
  `DATABASE_URL=… npm run admin:create -- пошта@example.com`
- Нові міграції (`db/migrations/*.sql`) на справжній базі запускаються вручну: `DATABASE_URL=… npm run db:migrate`.
- Тестовий сайт поки краще закрити від пошуковиків: **Settings → Deployment Protection** або не підключати власний домен.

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
   - `SITE_URL` не потрібен: на робочому деплої сайт сам вважає себе `https://www.nadiyadumka.com`. Задавайте лише, якщо адреса інша.
3. **Deploy**. Регіон функцій (Франкфурт, поруч із базою) і перенаправлення старих адрес Shopify задано у `vercel.json`.

Фото сайт бере прямо з CDN Supabase Storage: адресу вписує збірка з `SUPABASE_URL`. Тому після зміни `SUPABASE_URL` потрібен новий деплой.

## Фото з Shopify

Фото товарів лежать на `cdn.shopify.com`, а фото колекцій, головної та історій — на `www.nadiyadumka.com/cdn/shop/…`.
Другі зламаються в момент, коли домен перейде на Vercel; перші — коли закриється магазин Shopify. Тому до перемикання домену:

```sh
npm run images:migrate -- --limit 20   # спершу перевірка на 20 фото
npm run images:migrate                 # усі, ~5–6 хвилин
```

Скрипт качає кожне фото, робить розміри 480/960/1600 px (WebP) і основне до 2000 px (JPEG), кладе їх у сховище й міняє адреси в базі.
З `SUPABASE_URL` і ключем у `.env` фото йдуть одразу в Supabase Storage; базу бере ту, що в `DATABASE_URL` (порожньо — локальна).
Його можна перезапускати: перенесене не качається вдруге. Після нового імпорту CSV із Shopify запустіть його ще раз.

## Оплата й сповіщення

1. **Hutko.** У кабінеті Hutko візьміть Merchant ID і пароль (технічні налаштування). У Vercel → Settings → Environment Variables додайте `HUTKO_MERCHANT_ID` і `HUTKO_SECRET` для Production і зробіть Redeploy. Поки їх немає, на робочому сайті кнопка оформлення вимкнена, а на тестових збірках працює тестовий магазин Hutko (картка `4444 5555 1111 6666` — успіх, `4444 1111 5555 6666` — відмова).
2. **Telegram.** Створіть бота в @BotFather, додайте його в групу менеджерів і напишіть туди будь-що. Впишіть токен у `.env` як `TELEGRAM_BOT_TOKEN` і запустіть `npm run tg:chat`: він покаже id групи. У Vercel додайте `TELEGRAM_BOT_TOKEN` і `TELEGRAM_CHAT_ID`.
3. **Міграція.** Нові поля для замовлень і для порядку товарів у каталозі («Сітка»): `DATABASE_URL=… npm run db:migrate` (або `db:push`, він теж застосовує міграції).

Hutko повідомляє сайт про оплату на `/api/hutko`, а покупця повертає на `/checkout/<номер>/return`. Нічого налаштовувати в кабінеті Hutko для цього не треба: адреси передаються з кожним платежем.

## Перемикання домену www.nadiyadumka.com

1. `npm run images:migrate` на справжній базі, у підсумку «Адрес Shopify в базі лишилось: 0».
2. `DATABASE_URL=… npm run db:migrate`.
3. Vercel → Settings → Domains: додати `www.nadiyadumka.com` і `nadiyadumka.com` (з перенаправленням на www), DNS — як підкаже Vercel.
4. Після перемикання: Google Search Console → Sitemaps → `https://www.nadiyadumka.com/sitemap.xml`.
5. Shopify не закривати, доки не перевірите кілька старих посилань і фото.

## Після деплою

- Адмінка: `/admin`. Вхід тими самими пошта/пароль, що й локально. Новий акаунт чи скидання пароля:
  `DATABASE_URL=… npm run admin:create -- пошта@example.com`
- Нові міграції (`db/migrations/*.sql`) на справжній базі запускаються вручну: `DATABASE_URL=… npm run db:migrate`.
- Тестові адреси `*.vercel.app` закриті від пошуковиків самим сайтом (`robots.txt` віддає `Disallow: /` на будь-якій адресі, крім домену магазину).

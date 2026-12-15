-- Невдалі спроби входу в адмінку. У пам'яті процесу їх тримати не можна: на Vercel процесів багато і вони перезапускаються.
create table admin_login_failures (
  email text not null,
  at timestamptz not null default now()
);
create index on admin_login_failures (email, at);
alter table admin_login_failures enable row level security;

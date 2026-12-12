create table admins (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- Зберігаємо лише хеш токена: витік бази не дасть готових сесій.
create table admin_sessions (
  token_hash text primary key,
  admin_id bigint not null references admins on delete cascade,
  expires_at timestamptz not null
);

-- Товар, змінений в адмінці. Повторний імпорт із Shopify його не перезаписує.
alter table products add column edited_at timestamptz;

alter table admins enable row level security;
alter table admin_sessions enable row level security;

-- Які фото вже перенесено з Shopify у наше сховище: повторний запуск npm run images:migrate їх не качає вдруге.
create table image_imports (
  source text primary key,
  url text not null,
  created_at timestamptz not null default now()
);
alter table image_imports enable row level security;

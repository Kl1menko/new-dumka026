-- Образ: кілька товарів, які можна покласти в кошик разом. Ціна = сума речей.
create table looks (
  id bigint generated always as identity primary key,
  handle text not null unique,
  title text not null,
  image_url text not null,
  active boolean not null default true
);

create table look_items (
  look_id bigint not null references looks on delete cascade,
  product_id bigint not null references products on delete cascade,
  image_url text,
  position int not null default 0,
  primary key (look_id, product_id)
);

create table fitting_requests (
  id bigint generated always as identity primary key,
  name text not null,
  phone text not null,
  preferred_date date not null,
  note text not null default '',
  status text not null default 'new' check (status in ('new','confirmed','done','cancelled')),
  created_at timestamptz not null default now()
);

alter table looks enable row level security;
alter table look_items enable row level security;
alter table fitting_requests enable row level security;

-- Гроші зберігаються в найменших одиницях: копійки / центи.
create table products (
  id bigint generated always as identity primary key,
  handle text not null unique,
  title text not null,
  title_en text,
  description text not null default '',
  description_en text,
  product_type text not null default '',
  tags text[] not null default '{}',
  status text not null default 'draft' check (status in ('active','draft','archived')),
  options text[] not null default '{}',
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table product_images (
  id bigint generated always as identity primary key,
  product_id bigint not null references products on delete cascade,
  url text not null,
  alt text not null default '',
  position int not null default 1,
  unique (product_id, url)
);

create table variants (
  id bigint generated always as identity primary key,
  product_id bigint not null references products on delete cascade,
  option_values text[] not null default '{}',
  sku text,
  price_uah int not null check (price_uah >= 0),
  compare_at_uah int check (compare_at_uah >= 0),
  price_usd int check (price_usd >= 0),
  stock int not null default 0,
  allow_backorder boolean not null default false,
  image_url text,
  position int not null default 1,
  unique (product_id, option_values)
);

create table collections (
  id bigint generated always as identity primary key,
  handle text not null unique,
  title text not null,
  title_en text,
  description text not null default '',
  image_url text,
  position int not null default 0
);

create table collection_products (
  collection_id bigint not null references collections on delete cascade,
  product_id bigint not null references products on delete cascade,
  position int not null default 0,
  primary key (collection_id, product_id)
);
create index on collection_products (product_id);

-- Сторінки складаються з блоків, які редагує адмінка.
create table pages (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  sections jsonb not null default '[]',
  published boolean not null default true,
  updated_at timestamptz not null default now()
);

create table customers (
  id bigint generated always as identity primary key,
  email text unique,
  phone text,
  name text not null default '',
  created_at timestamptz not null default now()
);

create table promo_codes (
  id bigint generated always as identity primary key,
  code text not null unique check (code = upper(code)),
  kind text not null check (kind in ('percent','fixed_uah')),
  value int not null check (value > 0 and (kind <> 'percent' or value <= 100)),
  collection_id bigint references collections on delete cascade,
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses int,
  used_count int not null default 0,
  active boolean not null default true
);

create table orders (
  id bigint generated always as identity primary key,
  public_id uuid not null default gen_random_uuid() unique,
  customer_id bigint references customers,
  status text not null default 'new'
    check (status in ('new','confirmed','shipped','completed','cancelled')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending','paid','failed','refunded')),
  payment_ref text,
  currency text not null default 'UAH' check (currency in ('UAH','USD')),
  subtotal int not null,
  discount int not null default 0,
  shipping int not null default 0,
  total int not null,
  promo_code_id bigint references promo_codes,
  contact jsonb not null,
  delivery jsonb not null,
  note text not null default '',
  created_at timestamptz not null default now()
);
create index on orders (created_at desc);

-- Назва й ціна копіюються, щоб старі замовлення не змінювалися разом із товаром.
create table order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders on delete cascade,
  variant_id bigint references variants on delete set null,
  title text not null,
  variant_title text not null default '',
  price int not null,
  quantity int not null check (quantity > 0)
);
create index on order_items (order_id);

-- До бази ходить лише наш сервер. RLS без політик закриває публічний API Supabase.
alter table products enable row level security;
alter table product_images enable row level security;
alter table variants enable row level security;
alter table collections enable row level security;
alter table collection_products enable row level security;
alter table pages enable row level security;
alter table customers enable row level security;
alter table promo_codes enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;

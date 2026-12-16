-- Оформлення замовлення: мова покупця, резерв товару на час оплати, час оплати.
alter table orders add column lang text not null default 'uk';
alter table orders add column reserved_until timestamptz;
alter table orders add column paid_at timestamptz;
create index on orders (payment_status, reserved_until);

-- reserved: залишок цієї позиції списали при оформленні. Якщо оплата не пройде, повертаємо його назад.
alter table order_items add column reserved boolean not null default false;

-- Номери замовлень починаються з 1001: «№1001» виглядає краще, ніж «№1».
alter table orders alter column id restart with 1001;

-- Сторінки-історії колекцій (/pages/…) лежать у тій самій таблиці, що й головна.
alter table pages
  add column kind text not null default 'page' check (kind in ('page', 'story')),
  add column position int not null default 0;

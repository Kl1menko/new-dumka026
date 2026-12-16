-- Порядок у «Весь каталог», який менеджер задає в адмінці («Сітка»). Порожнє — нові товари: вони стоять першими.
alter table products add column position int;
create index on products (position);

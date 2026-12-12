-- Склад, догляд, параметри моделі та характеристики, витягнуті з опису. Формат описано в scripts/shopify-clean.js.
alter table products add column details jsonb not null default '{}';

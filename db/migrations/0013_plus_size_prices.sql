-- Розміри XL і більші коштують на 15% дорожче за менші розміри того ж кольору (округлено до 50 ₴), стара ціна так само.
-- Те саме правило рахує app/lib/pricing.js під час збереження товару в адмінці й імпорту; тут — одноразово для наявних товарів.
with v as (
  select v.id, v.product_id, v.price_uah, v.compare_at_uah,
    v.option_values[array_position(p.options, 'Розмір')] as size,
    case when array_position(p.options, 'Колір') is null then null else v.option_values[array_position(p.options, 'Колір')] end as color
  from variants v join products p on p.id = v.product_id
  where array_position(p.options, 'Розмір') is not null
), small as (
  select * from v where size <> all(array['XL','XXL','3XL']) and price_uah > 0
), target as (
  select x.id,
    coalesce((select min(s.price_uah) from small s where s.product_id = x.product_id and s.color is not distinct from x.color),
             (select min(s.price_uah) from small s where s.product_id = x.product_id)) as base,
    case when exists(select 1 from small s where s.product_id = x.product_id and s.color is not distinct from x.color)
      then (select max(s.compare_at_uah) from small s where s.product_id = x.product_id and s.color is not distinct from x.color)
      else (select max(s.compare_at_uah) from small s where s.product_id = x.product_id) end as base_compare
  from v x where x.size = any(array['XL','XXL','3XL'])
)
update variants t set
  price_uah = (round(target.base * 115 / 100.0 / 5000) * 5000)::int,
  compare_at_uah = case when target.base_compare > 0 then (round(target.base_compare * 115 / 100.0 / 5000) * 5000)::int end
from target where t.id = target.id and target.base is not null;

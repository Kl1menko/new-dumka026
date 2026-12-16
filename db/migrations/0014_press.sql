-- Блок «Медіа про нас» на головній, як «Press highlights» на старому сайті. Стоїть перед «Про бренд»; далі його змінюють в адмінці.
update pages set sections = (
  select jsonb_agg(e order by ord) from (
    select e, ord::numeric as ord from jsonb_array_elements(pages.sections) with ordinality as t(e, ord)
    union all
    select '{
      "type": "press", "title": "Медіа про нас", "title_en": "Press highlights",
      "items": [
        {"logo": "/press/ukrainian-fashion-week.jpg", "name": "Ukrainian Fashion Week",
         "title": "FW25-26: DUMKA показ", "title_en": "FW25-26: DUMKA fashion show",
         "url": "http://fashionweek.ua/uk/news/fw25-26-dumka-pokaz/"},
        {"logo": "/press/coolbaba.png", "name": "Cool''baba",
         "title": "Колекція «Grono» від DUMKA by Nadiya Dumka: витончена елегантність на Ukrainian Fashion Week",
         "title_en": "The “Grono” Collection by DUMKA by Nadiya Dumka: Refined Elegance at Ukrainian Fashion Week",
         "url": "https://coolbaba.in.ua/kolekcziya-grono-vid-dumka-by-nadiya-dumka-vytonchena-elegantnist-na-ukrainian-fashion-week/"},
        {"logo": "/press/harpers-bazaar-ua.jpg", "name": "Harper''s Bazaar UA",
         "title": "Головні тренди сезону осінь-зима 2025/26 з подіумів Ukrainian Fashion Week",
         "title_en": "The top trends for the Fall/Winter 2025/26 season from the runways of Ukrainian Fashion Week",
         "url": "https://harpersbazaar.com.ua/fashion/trends/holovni-trendy-sezonu-osin-zyma-202526-z-podiumiv-ukrainian-fashion-week/"}
      ]}'::jsonb,
      coalesce((select min(ord) from jsonb_array_elements(pages.sections) with ordinality as t(e, ord) where e->>'type' = 'story'), 1000000) - 0.5
  ) x
), updated_at = now()
where slug = 'home' and not sections @> '[{"type": "press"}]';

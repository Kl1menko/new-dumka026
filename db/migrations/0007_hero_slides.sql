-- Перший екран головної став слайдером: старий hero стає першим слайдом.
-- Текст на ньому стояв угорі ліворуч, а на телефоні був білим унизу.
update pages set sections = (
  select jsonb_agg(case
    when s->>'type' = 'hero' and not s ? 'slides'
      then jsonb_build_object('type', 'hero', 'slides', jsonb_build_array(
        (s - 'type') || '{"align": "top-left", "tone_mobile": "dark", "align_mobile": "bottom"}'::jsonb))
    else s end order by i)
  from jsonb_array_elements(sections) with ordinality as e(s, i))
where sections @> '[{"type": "hero"}]';

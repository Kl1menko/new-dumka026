-- category = тип одягу, season = сезонна колекція, hidden = службова добірка (не показуємо в меню).
alter table collections add column kind text not null default 'category'
  check (kind in ('category','season','hidden'));
update collections set kind = 'season'
  where handle like 'kolekcziya-%' or handle like 'колекція-%' or handle like 'fall-winter-%';
update collections set kind = 'hidden' where handle in ('bestsellers','frontpage','all');

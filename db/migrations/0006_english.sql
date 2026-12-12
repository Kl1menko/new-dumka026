-- Англійські поля для пошуковиків. title_en та description_en вже є. Порожнє поле означає «ще не перекладено».
alter table products add column seo_title_en text, add column seo_description_en text;

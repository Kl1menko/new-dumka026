// Назви для адмінки, потрібні і серверу, і сторінкам у браузері.

// category — тип одягу (меню «Магазин»), season — сезонна колекція, hidden — добірка для блоків головної (бестселери тощо).
export const KINDS = { category: "Категорія", season: "Сезонна колекція", hidden: "Добірка для головної" };
export const FITTING_STATUSES = { new: "Нові", confirmed: "Підтверджені", done: "Відбулися", cancelled: "Скасовані" };
// Скільки речей може бути в образі (блок «Зберіть образ»).
export const MAX_LOOK_ITEMS = 6;
// Статуси оплаченого замовлення. Неоплачені живуть окремо: payment_status pending/failed.
export const ORDER_STATUSES = { new: "Нові", confirmed: "В роботі", shipped: "Відправлені", completed: "Виконані", cancelled: "Скасовані" };

// Скільки товарів можна поставити в «Популярне» в пошуку.
export const MAX_POPULAR = 8;

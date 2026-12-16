// Оформлення замовлення: способи доставки й перевірка форми. Спільне для сервера й браузера.

export const DELIVERY = {
  branch: "Відділення Нової пошти",
  postomat: "Поштомат Нової пошти",
  courier: "Кур'єр Нової пошти",
  pickup: "Самовивіз із шоуруму у Львові",
  abroad: "Доставка за кордон",
};

export const DELIVERY_COST = {
  branch: "за тарифами Нової пошти",
  postomat: "за тарифами Нової пошти",
  courier: "за тарифами Нової пошти",
  pickup: "безкоштовно",
  abroad: "узгодимо окремо",
};

export const SHOWROOM = "Львів, вул. Шпитальна, 1, «Магнус», 3-й поверх";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Нова пошта приймає лише український номер: 380XXXXXXXXX. Пишуть його по-різному: 067…, +38 067…, 38067…
export function ukrainianPhone(raw) {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (/^0\d{9}$/.test(d)) return `38${d}`;
  if (/^380\d{9}$/.test(d)) return d;
  if (/^80\d{9}$/.test(d)) return `3${d}`;
  return null;
}

export function validateCheckout(input) {
  const text = (name, max = 200) => String(input[name] ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const method = Object.hasOwn(DELIVERY, input.delivery) ? input.delivery : "";
  const abroad = method === "abroad";
  const contact = {
    firstName: text("first_name", 60),
    lastName: text("last_name", 60),
    phone: abroad ? String(input.phone ?? "").replace(/[^\d+]/g, "").slice(0, 20) : ukrainianPhone(input.phone) ?? "",
    email: text("email", 120).toLowerCase(),
  };
  const errors = {};
  if (!contact.firstName) errors.first_name = "Вкажіть ім'я";
  if (!contact.lastName) errors.last_name = "Вкажіть прізвище";
  if (abroad ? !/^\+?\d{8,15}$/.test(contact.phone) : !contact.phone) {
    errors.phone = abroad ? "Вкажіть номер телефону з кодом країни" : "Вкажіть український номер, напр. 067 123 45 67";
  }
  if (abroad && !contact.email) errors.email = "Вкажіть email, щоб ми могли узгодити доставку";
  else if (contact.email && !EMAIL.test(contact.email)) errors.email = "Перевірте email";

  let delivery = { method };
  if (!method) errors.delivery = "Оберіть спосіб доставки";
  if (method === "branch" || method === "postomat" || method === "courier") {
    delivery.city = text("city");
    delivery.cityRef = text("city_ref", 36);
    if (!delivery.city || !UUID.test(delivery.cityRef)) errors.city = "Оберіть місто зі списку";
  }
  if (method === "branch" || method === "postomat") {
    delivery.warehouse = text("warehouse", 300);
    delivery.warehouseRef = text("warehouse_ref", 36);
    if (!errors.city && (!delivery.warehouse || !UUID.test(delivery.warehouseRef))) {
      errors.warehouse = method === "branch" ? "Оберіть відділення зі списку" : "Оберіть поштомат зі списку";
    }
  }
  if (method === "courier") {
    delivery.settlementRef = text("settlement_ref", 36);
    delivery.street = text("street");
    delivery.streetRef = text("street_ref", 36);
    delivery.house = text("house", 20);
    delivery.flat = text("flat", 20);
    if (!errors.city && (!delivery.street || !UUID.test(delivery.streetRef))) errors.street = "Оберіть вулицю зі списку";
    if (!delivery.house) errors.house = "Вкажіть номер будинку";
  }
  if (abroad) {
    delivery = { method, country: text("country", 80), city: text("abroad_city", 120), address: text("address", 300), postcode: text("postcode", 20) };
    if (!delivery.country) errors.country = "Вкажіть країну";
    if (!delivery.city) errors.abroad_city = "Вкажіть місто";
    if (!delivery.address) errors.address = "Вкажіть адресу";
    if (!delivery.postcode) errors.postcode = "Вкажіть поштовий індекс";
  }
  return { errors, value: { contact, delivery, note: String(input.note ?? "").trim().slice(0, 1000) } };
}

// Одним рядком для менеджера: в адмінці й у Telegram.
export function deliveryText(d) {
  const name = DELIVERY[d.method] ?? d.method;
  if (d.method === "branch" || d.method === "postomat") return `${name}: ${d.city}, ${d.warehouse}`;
  if (d.method === "courier") return `${name}: ${d.city}, ${d.street}, ${d.house}${d.flat ? `, кв. ${d.flat}` : ""}`;
  if (d.method === "abroad") return `${name}: ${d.country}, ${d.city}, ${d.address}, ${d.postcode}`;
  if (d.method === "pickup") return `${name}: ${SHOWROOM}`;
  return name;
}

export const fullName = (c) => `${c.firstName} ${c.lastName}`.trim();
export const phoneText = (p) => (/^380\d{9}$/.test(p) ? `+${p.slice(0, 2)} ${p.slice(2, 5)} ${p.slice(5, 8)} ${p.slice(8, 10)} ${p.slice(10)}` : p);

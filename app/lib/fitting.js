export const todayInKyiv = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Kyiv" });

const isDate = (s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
};

export function validateFitting(input, today) {
  const text = (v, max) => String(v ?? "").trim().slice(0, max);
  const value = {
    name: text(input.name, 100),
    phone: text(input.phone, 40).replace(/[^\d+]/g, ""),
    date: text(input.date, 10),
    note: text(input.note, 1000),
  };
  const errors = {};
  if (!value.name) errors.name = "Вкажіть ім'я";
  if (!/^\+?\d{10,15}$/.test(value.phone)) errors.phone = "Вкажіть номер телефону повністю";
  if (!isDate(value.date) || value.date < today) errors.date = "Оберіть дату від сьогодні";
  return { errors, value };
}

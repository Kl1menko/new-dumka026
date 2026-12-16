// Довідники Нової пошти (класичне API api.novaposhta.ua). Міста, відділення й вулиці віддаються і без ключа,
// NP_API_KEY знадобиться пізніше для створення ТТН. Браузер ходить сюди лише через наш /api/np.

const URL = "https://api.novaposhta.ua/v2.0/json/";
const TYPES = {
  branch: ["841339c7-591a-42e2-8233-7a0a00f0ed6f", "9a68df70-0267-42a8-bb5c-37f427e36ee4"], // поштове й вантажне відділення
  postomat: ["f9316480-5f2d-425d-bc2c-ac7cd29decf0"],
};
const CATEGORY = { branch: "Branch", postomat: "Postomat" };

async function call(modelName, calledMethod, methodProperties) {
  const response = await fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: process.env.NP_API_KEY ?? "", modelName, calledMethod, methodProperties }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Нова пошта відповіла ${response.status}`);
  const body = await response.json();
  if (!body.success) throw new Error(`Нова пошта: ${body.errors?.join("; ") || "помилка"}`);
  return body.data;
}

// Одні й ті самі запити («льв», «київ») повторюються постійно: тримаємо відповіді годину в пам'яті функції.
const cache = new Map();
async function cached(key, load) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = await load();
  if (cache.size > 500) cache.clear();
  cache.set(key, { value, until: Date.now() + 3600_000 });
  return value;
}

export function searchCities(q) {
  return cached(`c:${q.toLowerCase()}`, async () => {
    const [found] = await call("Address", "searchSettlements", { CityName: q, Limit: "20", Page: "1" });
    return (found?.Addresses ?? [])
      .filter((a) => a.DeliveryCity && Number(a.Warehouses) > 0)
      .map((a) => ({
        value: a.DeliveryCity,
        settlement: a.Ref,
        label: `${a.SettlementTypeCode} ${a.MainDescription}`.trim(),
        hint: [a.Region && `${a.Region} р-н`, a.Area && `${a.Area} обл.`].filter(Boolean).join(", "),
        courier: Boolean(a.AddressDeliveryAllowed),
      }));
  });
}

export function searchWarehouses(cityRef, kind, q) {
  return cached(`w:${cityRef}:${kind}:${q.toLowerCase()}`, async () => {
    const lists = await Promise.all(TYPES[kind].map((type) => call("Address", "getWarehouses", {
      CityRef: cityRef, TypeOfWarehouseRef: type, FindByString: q, Limit: "500", Page: "1", Language: "UA",
    })));
    const number = q.match(/^\D*(\d+)\D*$/)?.[1];
    return lists.flat()
      .filter((w) => w.CategoryOfWarehouse === CATEGORY[kind] && w.WarehouseStatus === "Working")
      // Шукають зазвичай за номером: «12» має показати №12 першим, а не №112.
      .sort((a, b) => (b.Number === number) - (a.Number === number) || Number(a.Number) - Number(b.Number))
      .slice(0, 60)
      .map((w) => ({ value: w.Ref, label: w.Description }));
  });
}

export function searchStreets(settlementRef, q) {
  return cached(`s:${settlementRef}:${q.toLowerCase()}`, async () => {
    const [found] = await call("Address", "searchSettlementStreets", { StreetName: q, SettlementRef: settlementRef, Limit: "20" });
    return (found?.Addresses ?? []).map((s) => ({ value: s.SettlementStreetRef, label: s.Present }));
  });
}

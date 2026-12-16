import { createHash } from "node:crypto";

// Оплата через Hutko (pay.hutko.org). Схема: сервер створює платіж → покупець платить на сторінці Hutko →
// Hutko повідомляє наш /api/hutko і повертає покупця на response_url.
const API = "https://pay.hutko.org/api";
// Публічний тестовий магазин із документації Hutko: картка 4444555511116666 — успіх, 4444111155556666 — відмова.
const TEST = { merchantId: "1700002", secret: "test" };

export function hutkoConfig() {
  if (process.env.HUTKO_MERCHANT_ID && process.env.HUTKO_SECRET) {
    return { merchantId: process.env.HUTKO_MERCHANT_ID, secret: process.env.HUTKO_SECRET, test: false };
  }
  // На робочому сайті без ключів не беремо гроші «в тестовий магазин»: оформлення просто не відкриється.
  return process.env.VERCEL_ENV === "production" ? null : { ...TEST, test: true };
}

// Підпис: пароль і всі непорожні значення, відсортовані за назвою поля, через «|», SHA-1.
export function sign(params, secret) {
  const values = Object.keys(params)
    .filter((key) => key !== "signature" && key !== "response_signature_string")
    .sort()
    .map((key) => params[key])
    .filter((v) => v !== "" && v !== null && v !== undefined)
    .map(String);
  return createHash("sha1").update([secret, ...values].join("|"), "utf8").digest("hex");
}

export function verify(params, config = hutkoConfig()) {
  return Boolean(config && typeof params?.signature === "string" && String(params.merchant_id) === config.merchantId
    && params.signature === sign(params, config.secret));
}

async function post(path, fields, config) {
  const request = { ...fields, merchant_id: config.merchantId };
  request.signature = sign(request, config.secret);
  const response = await fetch(`${API}/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ request }),
    signal: AbortSignal.timeout(15000),
  });
  const body = (await response.json().catch(() => null))?.response;
  if (!response.ok || !body) throw new Error(`Hutko відповів ${response.status}`);
  return body;
}

// Повертає адресу сторінки оплати. amount — у копійках.
export async function createCheckout({ orderId, amount, description, responseUrl, callbackUrl, lang, email }, config = hutkoConfig()) {
  const body = await post("checkout/url/", {
    version: "1.0.1",
    order_id: orderId,
    order_desc: description,
    amount,
    currency: "UAH",
    lang: lang === "en" ? "en" : "uk",
    response_url: responseUrl,
    server_callback_url: callbackUrl,
    lifetime: 1800,
    ...(email ? { sender_email: email } : {}),
  }, config);
  if (body.response_status !== "success" || !body.checkout_url) {
    throw new Error(`Hutko: ${body.error_message ?? "не вдалося створити платіж"} (${body.error_code ?? "?"})`);
  }
  return body.checkout_url;
}

// Стан платежу напряму в Hutko: коли повідомлення до нас не дійшло (локально його й не буде).
export async function paymentStatus(orderId, config = hutkoConfig()) {
  const body = await post("status/order_id", { order_id: orderId, version: "1.0.1" }, config);
  return body.response_status === "success" ? body : null;
}

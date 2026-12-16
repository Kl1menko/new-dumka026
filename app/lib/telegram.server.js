// Сповіщення менеджерам у Telegram: оплачені замовлення й записи на примірку.
// TELEGRAM_BOT_TOKEN — від @BotFather, TELEGRAM_CHAT_ID — чат або група, куди бот пише (npm run tg:chat підкаже id).

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Ніколи не кидає помилку: замовлення важливіше за сповіщення, воно й так є в адмінці.
export async function notify(html) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chats = (process.env.TELEGRAM_CHAT_ID ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!token || !chats.length) return false;
  const results = await Promise.all(chats.map(async (chat_id) => {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id, text: html, parse_mode: "HTML", disable_web_page_preview: true }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) console.error("Telegram:", response.status, await response.text());
      return response.ok;
    } catch (error) {
      console.error("Telegram:", error.message);
      return false;
    }
  }));
  return results.some(Boolean);
}

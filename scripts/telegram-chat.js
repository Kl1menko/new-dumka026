// npm run tg:chat — показує id чатів, де бот бачив повідомлення. Додайте бота в групу менеджерів,
// напишіть там будь-що й запустіть: id групи (від'ємне число) впишіть у TELEGRAM_CHAT_ID.
const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  console.error("Задайте TELEGRAM_BOT_TOKEN у .env (токен від @BotFather)");
  process.exit(1);
}
const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates`);
const body = await response.json();
if (!body.ok) {
  console.error("Telegram:", body.description);
  process.exit(1);
}
const chats = new Map();
for (const update of body.result) {
  const chat = (update.message ?? update.my_chat_member ?? update.channel_post)?.chat;
  if (chat) chats.set(chat.id, chat.title ?? [chat.first_name, chat.last_name].filter(Boolean).join(" "));
}
if (!chats.size) console.log("Бот ще не бачив жодного повідомлення. Напишіть йому або в групу, де він є, і запустіть ще раз.");
for (const [id, name] of chats) console.log(`${id}\t${name}`);

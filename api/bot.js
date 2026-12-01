// Телеграм-бот «Предложка» Kavkaz Cars — серверная функция Vercel (вебхук).
// Переменные окружения в Vercel → Settings → Environment Variables:
//   BOT_TOKEN       — токен от @BotFather
//   OWNER_ID        — твой Telegram id (бот подскажет его по команде /myid)
//   WEBHOOK_SECRET  — любая длинная строка-пароль
// Подключить вебхук: открыть в браузере https://<сайт>/api/bot?setup=<WEBHOOK_SECRET>

const API = (m) => `https://api.telegram.org/bot${process.env.BOT_TOKEN}/${m}`;
const tg = async (m, body) => {
  const r = await fetch(API(m), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({}));
};

const KINDS = {
  idea: { btn: '💡 Идея / доработка', ask: 'Напиши, что добавить или поменять в игре. Можно приложить скрин.' },
  car: { btn: '🚗 Хочу машину', ask: 'Какую машину добавить? Марка, модель, поколение — и почему её ждёшь.' },
  map: { btn: '🗺 Карта / место', ask: 'Какое место, город или улицу добавить?' },
  bug: { btn: '🐞 Нашёл баг', ask: 'Что сломалось? Где это было, на какой машине и телефоне. Скрин или видео очень помогут.' },
};
const MENU = { inline_keyboard: [[{ text: KINDS.idea.btn, callback_data: 'k:idea' }, { text: KINDS.car.btn, callback_data: 'k:car' }], [{ text: KINDS.map.btn, callback_data: 'k:map' }, { text: KINDS.bug.btn, callback_data: 'k:bug' }]] };
const HELLO = 'Салам! Это предложка игры <b>Kavkaz Cars</b> 🏁\n\nПиши сюда, что добавить в игру: машины, карты, фишки, или если нашёл баг. Всё читаем лично.\n\nВыбери тему или просто отправь сообщение:';
const TAG = /#(idea|car|map|bug)/;
const esc = (s) => String(s || '').replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));

export default async function handler(req, res) {
  const secret = process.env.WEBHOOK_SECRET || '';
  // разовая настройка вебхука
  if (req.method === 'GET') {
    const q = new URL(req.url, 'http://x').searchParams;
    if (secret && q.get('setup') === secret) {
      const url = `https://${req.headers['x-forwarded-host'] || req.headers.host}/api/bot`;
      const r = await tg('setWebhook', { url, secret_token: secret, allowed_updates: ['message', 'callback_query'] });
      await tg('setMyCommands', { commands: [{ command: 'start', description: 'Меню предложки' }, { command: 'car', description: 'Предложить машину' }, { command: 'bug', description: 'Сообщить о баге' }] });
      return res.status(200).json({ webhook: url, telegram: r });
    }
    return res.status(200).send('Kavkaz Cars bot: ok');
  }
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).end();
  const u = req.body || {};
  const owner = String(process.env.OWNER_ID || '');
  try {
    if (u.callback_query) {
      const cq = u.callback_query, k = (cq.data || '').slice(2);
      await tg('answerCallbackQuery', { callback_query_id: cq.id });
      if (KINDS[k]) await tg('sendMessage', { chat_id: cq.message.chat.id, text: `${KINDS[k].ask}\n\n#${k}`, reply_markup: { force_reply: true, input_field_placeholder: 'Твоё сообщение…' } });
      return res.status(200).end();
    }
    const m = u.message;
    if (!m || m.chat.type !== 'private') return res.status(200).end();
    const chat = m.chat.id, text = m.text || m.caption || '';

    if (text === '/myid') { await tg('sendMessage', { chat_id: chat, text: `Твой id: <code>${chat}</code>`, parse_mode: 'HTML' }); return res.status(200).end(); }
    if (text.startsWith('/start')) { await tg('sendMessage', { chat_id: chat, text: HELLO, parse_mode: 'HTML', reply_markup: MENU }); return res.status(200).end(); }
    const cmd = text.match(/^\/(idea|car|map|bug)\b/);
    if (cmd) { await tg('sendMessage', { chat_id: chat, text: `${KINDS[cmd[1]].ask}\n\n#${cmd[1]}`, reply_markup: { force_reply: true } }); return res.status(200).end(); }

    // ответ владельца: reply на карточку предложения → уходит автору
    if (owner && String(chat) === owner && m.reply_to_message) {
      const src = (m.reply_to_message.text || m.reply_to_message.caption || '').match(/id:(\d+)/);
      if (src) {
        await tg('copyMessage', { chat_id: src[1], from_chat_id: chat, message_id: m.message_id });
        await tg('sendMessage', { chat_id: chat, text: '✅ Ответ отправлен', reply_to_message_id: m.message_id });
        return res.status(200).end();
      }
    }

    // предложение от игрока
    const tag = ((m.reply_to_message && (m.reply_to_message.text || '').match(TAG)) || [])[1] || 'idea';
    const f = m.from || {};
    const who = `${esc([f.first_name, f.last_name].filter(Boolean).join(' '))}${f.username ? ' @' + esc(f.username) : ''}`;
    if (owner) {
      await tg('sendMessage', { chat_id: owner, parse_mode: 'HTML', text: `${KINDS[tag].btn}\nот ${who} · id:${chat}\n\n${esc(text) || '<i>(вложение ниже)</i>'}\n\n<i>Ответь на это сообщение — ответ уйдёт автору.</i>` });
      if (!m.text) await tg('copyMessage', { chat_id: owner, from_chat_id: chat, message_id: m.message_id });
    }
    await tg('sendMessage', { chat_id: chat, text: 'Принято, спасибо! 🙌 Мы всё читаем. Можешь написать ещё или выбрать тему:', reply_markup: MENU });
  } catch (e) {
    console.error(e);
  }
  return res.status(200).end();
}

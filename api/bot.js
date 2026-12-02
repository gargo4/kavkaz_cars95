// Телеграм-бот «Предложка» Kavkaz Cars — серверная функция Vercel (вебхук).
// Переменные окружения в Vercel → Settings → Environment Variables:
//   BOT_TOKEN       — токен от @BotFather
//   OWNER_ID        — твой Telegram id (бот подскажет его по команде /myid)
//   WEBHOOK_SECRET  — (необязательно) любая строка-пароль
// Подключить: открыть в браузере https://<сайт>/api/bot?setup=1  (или ?setup=<WEBHOOK_SECRET>, если он задан)
// Это же настроит имя, описание и команды бота.

// токен: из настроек Vercel, если задан, иначе — вшитый (по решению владельца; репозиторий приватный)
const BOT_TOKEN = process.env.BOT_TOKEN || '9140205872:AAEOorvB_JOmv1Mmtdww1LMd7slVQa2VG3k';
const OWNER_ID = process.env.OWNER_ID || '8001577068';   // владелец (@crslxx, подтвердил) — сюда приходят предложки
const API = (m) => `https://api.telegram.org/bot${BOT_TOKEN}/${m}`;
const tg = async (m, body) => {
  const r = await fetch(API(m), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json().catch(() => ({}));
};

// промокоды игры: та же схема, что в mobile/economy.js (соль, FNV-1a, base32)
const PROMO_ON = false;   // промокоды выключены, пока в игре нет экономики (бета)
const SALT = 'kc95-predlozhka-2026', B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const AMOUNTS = { A: 1000, B: 2000, C: 5000, D: 10000, E: 25000 };
const fnv32 = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; };
const b32 = (n, len) => { let o = ''; for (let i = 0; i < len; i++) { o += B32[n % 32]; n = Math.floor(n / 32); } return o; };
const makeCode = (letter, body) => `KC-${letter}${body}-${b32(fnv32(SALT + letter + body), 6)}`;
const dayKey = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);   // день по Москве
// за предложку — 2000 ₭, один код на человека в день (код одинаковый весь день — повторно не начислится)
const dailyCode = (uid) => makeCode('B', b32(fnv32(SALT + 'u' + uid + dayKey()), 5));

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
    const st = q.get('setup');
    if (st && BOT_TOKEN && (secret ? st === secret : true)) {
      const url = `https://${req.headers['x-forwarded-host'] || req.headers.host}/api/bot`;
      const wh = { url, allowed_updates: ['message', 'callback_query'] }; if (secret) wh.secret_token = secret;
      const r = await tg('setWebhook', wh);
      const out = { webhook: url, telegram: r };
      out.commands = await tg('setMyCommands', { commands: [{ command: 'start', description: 'Меню предложки' }, { command: 'idea', description: 'Идея / доработка' }, { command: 'car', description: 'Предложить машину' }, { command: 'map', description: 'Предложить место / карту' }, { command: 'bug', description: 'Сообщить о баге' }] });
      out.name = await tg('setMyName', { name: 'Kavkaz Cars · Предложка' });
      out.short = await tg('setMyShortDescription', { short_description: 'Предложка игры Kavkaz Cars: идеи, машины, карты и баги. Пиши — всё читаем лично 🏁' });
      out.descr = await tg('setMyDescription', { description: 'Салам! Это предложка игры Kavkaz Cars — кавказская машинная движуха: Приора, Камри, Гелик, Рендж, пневма, кортежи, Грозный и Гудермес.\n\nЧто сюда писать:\n💡 идеи и доработки\n🚗 какую машину добавить\n🗺 какие места и карты сделать\n🐞 баги — что сломалось, где и на каком телефоне (скрин или видео — вообще топ)\n\nЖми «Старт» и выбирай тему 👇' });
      // аватарка: берём картинку с этого же сайта и загружаем боту
      try {
        const img = await fetch(`https://${req.headers['x-forwarded-host'] || req.headers.host}/assets/promo/bot_avatar.jpg`);
        if (img.ok) {
          const fd = new FormData();
          fd.append('photo', JSON.stringify({ type: 'static', photo: 'attach://ava' }));
          fd.append('ava', new Blob([await img.arrayBuffer()], { type: 'image/jpeg' }), 'avatar.jpg');
          out.photo = await fetch(API('setMyProfilePhoto'), { method: 'POST', body: fd }).then((r) => r.json());
        } else out.photo = 'нет картинки ' + img.status;
      } catch (e) { out.photo = String(e); }
      out.me = await tg('getMe', {});
      return res.status(200).json(out);
    }
    return res.status(200).send('Kavkaz Cars bot: ok');
  }
  if (secret && req.headers['x-telegram-bot-api-secret-token'] !== secret) return res.status(401).end();
  const u = req.body || {};
  const owner = String(OWNER_ID);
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
    // владелец: /code 5000 — выдать промокод (1000, 2000, 5000, 10000 или 25000 ₭)
    if (String(chat) === String(OWNER_ID) && /^\/code\b/.test(text)) {
      const want = +(text.split(/\s+/)[1] || 5000), letter = Object.keys(AMOUNTS).find((k) => AMOUNTS[k] === want) || 'C';
      const code = makeCode(letter, b32(Math.floor(Math.random() * 2 ** 25), 5));
      await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `🎁 Промокод на ${AMOUNTS[letter].toLocaleString('ru-RU')} ₭:\n<code>${code}</code>\n\nОдин раз на устройство. Перешли кому хочешь.` });
      return res.status(200).end();
    }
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
    if (!owner) { await tg('sendMessage', { chat_id: chat, text: 'Бот ещё настраивается — попробуй чуть позже 🙏' }); return res.status(200).end(); }
    {
      await tg('sendMessage', { chat_id: owner, parse_mode: 'HTML', text: `${KINDS[tag].btn}\nот ${who} · id:${chat}\n\n${esc(text) || '<i>(вложение ниже)</i>'}\n\n<i>Ответь на это сообщение — ответ уйдёт автору.</i>` });
      if (!m.text) await tg('copyMessage', { chat_id: owner, from_chat_id: chat, message_id: m.message_id });
    }
    await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: PROMO_ON ? `Принято, спасибо! 🙌 Мы всё читаем.\n\n🎁 Бонус за предложку — промокод на 2 000 ₭ (раз в день):\n<code>${dailyCode(chat)}</code>\nВведи его в игре: гараж → 🎁.\n\nМожешь написать ещё или выбрать тему:` : 'Принято, спасибо! 🙌 Мы всё читаем. Можешь написать ещё или выбрать тему:', reply_markup: MENU });
  } catch (e) {
    console.error(e);
  }
  return res.status(200).end();
}

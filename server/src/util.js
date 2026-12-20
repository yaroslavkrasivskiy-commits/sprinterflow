// Спільні допоміжні функції.
const pad = (n) => String(n).padStart(2, "0");

/** Дата → рядок 'YYYY-MM-DD HH:MM:SS' (однаково для MySQL і SQLite). */
function toDb(d) {
  const x = d instanceof Date ? d : new Date(d);
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())} ${pad(x.getHours())}:${pad(x.getMinutes())}:${pad(x.getSeconds())}`;
}

/** Рядок з БД → Date. */
function fromDb(s) {
  if (s == null) return null;
  if (s instanceof Date) return s;
  return new Date(String(s).replace(" ", "T"));
}

/** Округлення грошей до центів. */
const money = (v) => Math.round(Number(v) * 100) / 100;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Обгортка для async-обробників Express: помилки потрапляють у спільний обробник. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { toDb, fromDb, money, HttpError, wrap };

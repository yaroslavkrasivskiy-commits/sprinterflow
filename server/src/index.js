// Точка входу сервера:  npm start  (або npm run dev для розробки)
const cfg = require("./config");
const db = require("./db");
const app = require("./app");
const { createSchema } = require("./schema");

createSchema(db)
  .then(() => app.listen(cfg.PORT, () => console.log(`SprinterFlow API: http://localhost:${cfg.PORT}`)))
  .catch((e) => { console.error("Не вдалося підключитися до БД:", e.message); process.exit(1); });

// Налаштування системи SprinterFlow. Усі параметри можна змінити змінними середовища (.env).
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const env = (name, def) => process.env[name] ?? def;

module.exports = {
  ROOT,
  PORT: Number(env("PORT", 3001)),
  // Підключення до БД: mysql2 (основний варіант) або better-sqlite3 (тести та демо без MySQL)
  DB_CLIENT: env("DB_CLIENT", "better-sqlite3"),
  DATABASE_URL: env("DATABASE_URL", "mysql://sprinter:sprinter@localhost:3306/sprinterflow"),
  SQLITE_FILE: env("SQLITE_FILE", path.join(ROOT, "sprinterflow.db")),

  JWT_SECRET: env("JWT_SECRET", "change-me-in-production"),
  TOKEN_TTL_HOURS: Number(env("TOKEN_TTL_HOURS", 12)),

  // Бізнес-параметри математичної моделі (розділ 2.2 записки)
  MIN_MARGIN_PERCENT: Number(env("MIN_MARGIN_PERCENT", 10)),
  ROAD_FACTOR: Number(env("ROAD_FACTOR", 1.17)),
  AVG_SPEED_MPH: Number(env("AVG_SPEED_MPH", 50)),
  MAX_DEADHEAD_MILES: Number(env("MAX_DEADHEAD_MILES", 300)),
  WEIGHT_MARGIN: Number(env("WEIGHT_MARGIN", 0.7)),
  WEIGHT_DEADHEAD: Number(env("WEIGHT_DEADHEAD", 0.3)),

  UPLOAD_DIR: env("UPLOAD_DIR", path.join(ROOT, "uploads")),
  MAX_UPLOAD_MB: Number(env("MAX_UPLOAD_MB", 10)),
  ALLOWED_EXTENSIONS: [".pdf", ".jpg", ".jpeg", ".png"],
};

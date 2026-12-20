// Підключення до бази даних через query builder Knex.
const knexFactory = require("knex");
const cfg = require("./config");

function createDb() {
  if (cfg.DB_CLIENT === "mysql2") {
    const u = new URL(cfg.DATABASE_URL);
    // MySQL 8 за замовчуванням використовує caching_sha2_password: без TLS драйвер має отримати
    // публічний ключ сервера. Для локального сервера (localhost, Docker, GitHub Actions) це безпечно,
    // бо з'єднання не виходить за межі машини; для віддаленого сервера використовуйте ?ssl=true.
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    return knexFactory({
      client: "mysql2",
      connection: {
        host: u.hostname, port: Number(u.port || 3306), user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password), database: u.pathname.slice(1),
        ssl: u.searchParams.get("ssl") === "true" ? { rejectUnauthorized: true } : undefined,
        allowPublicKeyRetrieval: local || u.searchParams.get("allowPublicKeyRetrieval") === "true",
        dateStrings: true, decimalNumbers: true, charset: "utf8mb4",
      },
      pool: { min: 0, max: 10 },
    });
  }
  return knexFactory({
    client: "better-sqlite3",
    connection: { filename: cfg.SQLITE_FILE },
    useNullAsDefault: true,
    pool: { afterCreate: (conn, done) => { conn.pragma("foreign_keys = ON"); done(); } },
  });
}

const db = createDb();
module.exports = db;

// Окрема тимчасова БД і папка для файлів на кожен запуск тестів.
// За замовчуванням — SQLite у тимчасовій папці; у GitHub Actions тести запускаються ще й на MySQL 8
// (DB_CLIENT=mysql2 і DATABASE_URL задаються у .github/workflows/ci.yml).
const fs = require("fs");
const os = require("os");
const path = require("path");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sf-test-"));
if (!process.env.DB_CLIENT) process.env.DB_CLIENT = "better-sqlite3";
process.env.SQLITE_FILE = path.join(tmp, "test.db");
process.env.UPLOAD_DIR = path.join(tmp, "uploads");

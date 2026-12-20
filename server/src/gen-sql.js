// Генерує DDL-скрипт для MySQL (sql/schema.sql) з тієї самої схеми, без підключення до БД.
const fs = require("fs");
const path = require("path");
const knex = require("knex");
const { createSchema } = require("./schema");

const dry = knex({ client: "mysql2" });
const out = ["-- Схема БД SprinterFlow для MySQL 8 (згенеровано з server/src/schema.js)",
  "CREATE DATABASE IF NOT EXISTS sprinterflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;", "USE sprinterflow;", ""];
const fake = {
  fn: dry.fn,
  schema: {
    hasTable: async () => false,
    createTable: (name, cb) => { out.push(dry.schema.createTable(name, cb).toString().replace(/;\n/g, ";\n") + ";\n"); return Promise.resolve(); },
  },
};
createSchema(fake).then(() => {
  fs.writeFileSync(path.join(__dirname, "..", "..", "sql", "schema.sql"), out.join("\n"));
  console.log("sql/schema.sql створено");
  return dry.destroy();
});

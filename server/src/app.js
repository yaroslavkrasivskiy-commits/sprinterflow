// Express-застосунок: маршрути API, статичні файли клієнта, обробка помилок.
const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const cfg = require("./config");

const app = express();
app.use(express.json({ limit: "1mb" }));

app.use("/api", require("./routes/auth"));
app.use("/api", require("./routes/directory"));
app.use("/api/loads", require("./routes/loads"));
app.use("/api/trips", require("./routes/trips"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api", (_req, res) => res.status(404).json({ detail: "Маршрут не знайдено" }));

// зібраний React-клієнт (npm run build → client/dist)
const dist = path.join(cfg.ROOT, "client", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

// єдиний обробник помилок: відповідь {detail: "..."} з відповідним HTTP-кодом
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ detail: `Файл більший за ${cfg.MAX_UPLOAD_MB} МБ` });
  }
  if (err.type === "entity.parse.failed") return res.status(400).json({ detail: "Некоректний JSON" });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ detail: status === 500 ? "Внутрішня помилка сервера" : err.message });
});

module.exports = app;

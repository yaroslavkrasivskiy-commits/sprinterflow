// Рейси: перегляд, зміна статусів, документи.
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const cfg = require("../config");
const db = require("../db");
const S = require("../schemas");
const repo = require("../repo");
const { assertTransition } = require("../services/tripStatus");
const { DOC_TYPES } = require("../schema");
const { authenticate } = require("../security");
const { HttpError, wrap, toDb } = require("../util");

const router = express.Router();
router.use(authenticate);

const ACTIVE = ["booked", "dispatched", "at_pickup", "loaded", "in_transit", "delivered", "pod_received"];
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: cfg.MAX_UPLOAD_MB * 1024 * 1024 } });

async function getTrip(id, user) {
  const trip = await db("trips").where({ id }).first();
  if (!trip) throw new HttpError(404, "Рейс не знайдено");
  if (user.role === "driver" && trip.driver_id !== user.driver_id) throw new HttpError(403, "Недостатньо прав доступу");
  return trip;
}

const tripOut = async (trip) => (await repo.trips(db, [trip], { details: true }))[0];

router.get("/", wrap(async (req, res) => {
  const q = db("trips").orderBy("booked_at", "desc");
  if (req.user.role === "driver") q.where({ driver_id: req.user.driver_id });
  if (req.query.status) q.where({ status: req.query.status });
  if (req.query.active === "true") q.whereIn("status", ACTIVE);
  res.json(await repo.trips(db, await q));
}));

router.get("/:id", wrap(async (req, res) => res.json(await tripOut(await getTrip(req.params.id, req.user)))));

// POST /api/trips/:id/status — зміна статусу за правилами скінченного автомата
router.post("/:id/status", wrap(async (req, res) => {
  const { status: to, comment } = S.parse(S.status, req.body);
  await db.transaction(async (trx) => {
    const trip = await trx("trips").where({ id: req.params.id }).first();
    if (!trip) throw new HttpError(404, "Рейс не знайдено");
    if (req.user.role === "driver" && trip.driver_id !== req.user.driver_id) throw new HttpError(403, "Недостатньо прав доступу");
    const hasPod = !!(await trx("documents").where({ trip_id: trip.id, doc_type: "pod" }).first());
    assertTransition({ from: trip.status, to, user: req.user, tripDriverId: trip.driver_id, hasPod });

    const now = toDb(new Date());
    const upd = { status: to };
    if (to === "delivered") {
      upd.delivered_at = now;
      const load = await trx("loads").where({ id: trip.load_id }).first();
      await trx("drivers").where({ id: trip.driver_id }).update({ status: "available", current_city_id: load.delivery_city_id });
    } else if (to === "closed") {
      upd.closed_at = now;
    } else if (to === "cancelled") {
      await trx("drivers").where({ id: trip.driver_id }).update({ status: "available" });
      await trx("loads").where({ id: trip.load_id }).update({ status: "new" });
    }
    await trx("trips").where({ id: trip.id }).update(upd);
    await trx("trip_status_history").insert({ trip_id: trip.id, from_status: trip.status, to_status: to,
      changed_by_id: req.user.id, changed_at: now, comment: comment || null });
  });
  res.json(await tripOut(await getTrip(req.params.id, req.user)));
}));

// POST /api/trips/:id/documents — завантаження документа рейсу
router.post("/:id/documents", upload.single("file"), wrap(async (req, res) => {
  const trip = await getTrip(req.params.id, req.user);
  const docType = req.body.doc_type;
  if (!DOC_TYPES.includes(docType)) throw new HttpError(422, `Тип документа має бути одним із: ${DOC_TYPES.join(", ")}`);
  if (!req.file) throw new HttpError(422, "Файл не передано");
  const ext = path.extname(req.file.originalname || "").toLowerCase();
  if (!cfg.ALLOWED_EXTENSIONS.includes(ext)) throw new HttpError(422, "Дозволені формати: PDF, JPG, PNG");
  if (!req.file.size) throw new HttpError(422, "Файл порожній");

  fs.mkdirSync(cfg.UPLOAD_DIR, { recursive: true });
  const stored = `${trip.id}_${crypto.randomUUID().replace(/-/g, "")}${ext}`;
  fs.writeFileSync(path.join(cfg.UPLOAD_DIR, stored), req.file.buffer);
  const [id] = await db("documents").insert({ trip_id: trip.id, doc_type: docType, filename: path.basename(req.file.originalname),
    stored_path: stored, size_bytes: req.file.size, uploaded_by_id: req.user.id, uploaded_at: toDb(new Date()) });
  const doc = await db("documents").where({ id }).first();
  res.status(201).json({ id: doc.id, doc_type: doc.doc_type, filename: doc.filename, size_bytes: doc.size_bytes,
    uploaded_at: String(doc.uploaded_at).replace(" ", "T") });
}));

// GET /api/trips/documents/:id — завантаження файлу документа
router.get("/documents/:docId", wrap(async (req, res) => {
  const doc = await db("documents").where({ id: req.params.docId }).first();
  if (!doc) throw new HttpError(404, "Документ не знайдено");
  await getTrip(doc.trip_id, req.user);
  const file = path.join(cfg.UPLOAD_DIR, doc.stored_path);
  if (!fs.existsSync(file)) throw new HttpError(404, "Файл відсутній на сервері");
  res.download(file, doc.filename);
}));

module.exports = router;

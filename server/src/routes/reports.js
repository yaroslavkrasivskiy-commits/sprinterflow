const express = require("express");
const db = require("../db");
const reports = require("../services/reports");
const { authenticate, staffOnly } = require("../security");
const { HttpError, wrap } = require("../util");

const router = express.Router();
router.use(authenticate, staffOnly);

const day = (d) => d.toISOString().slice(0, 10);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function range(q) {
  const to = q.date_to || day(new Date());
  const from = q.date_from || day(new Date(Date.now() - 30 * 864e5));
  if (!ISO.test(from) || !ISO.test(to)) throw new HttpError(422, "Дата має формат РРРР-ММ-ДД");
  if (from > to) throw new HttpError(422, "Початок періоду пізніше за кінець");
  return [from, to];
}

router.get("/dashboard", wrap(async (_req, res) => {
  const count = async (q) => Number((await q.count({ c: "id" }).first()).c);
  const drivers = await db("drivers").select("status").count({ c: "id" }).groupBy("status");
  const ds = Object.fromEntries(drivers.map((r) => [r.status, Number(r.c)]));
  const today = day(new Date());
  res.json({
    open_loads: await count(db("loads").where({ status: "new" })),
    active_trips: await count(db("trips").whereIn("status", ["booked", "dispatched", "at_pickup", "loaded", "in_transit"])),
    awaiting_pod: await count(db("trips").where({ status: "delivered" })),
    drivers: { available: ds.available || 0, on_trip: ds.on_trip || 0, off_duty: ds.off_duty || 0 },
    week: await reports.summary(db, day(new Date(Date.now() - 6 * 864e5)), today),
  });
}));

router.get("/summary", wrap(async (req, res) => res.json(await reports.summary(db, ...range(req.query)))));
router.get("/brokers", wrap(async (req, res) => res.json(await reports.byBroker(db, ...range(req.query)))));
router.get("/dispatchers", wrap(async (req, res) => res.json(await reports.byDispatcher(db, ...range(req.query)))));

router.get("/trips.csv", wrap(async (req, res) => {
  const [from, to] = range(req.query);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="trips_${from}_${to}.csv"`);
  res.send(await reports.tripsCsv(db, from, to));
}));

module.exports = router;

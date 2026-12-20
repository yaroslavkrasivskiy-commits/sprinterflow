// Схема бази даних: 9 таблиць (ER-діаграма — додаток А записки).
const ROLES = ["admin", "dispatcher", "driver"];
const DRIVER_STATUSES = ["available", "on_trip", "off_duty"];
const LOAD_STATUSES = ["new", "booked", "cancelled", "expired"];
const LOAD_SOURCES = ["DAT", "Truckstop", "email", "phone"];
const TRIP_STATUSES = ["booked", "dispatched", "at_pickup", "loaded", "in_transit",
  "delivered", "pod_received", "closed", "cancelled"];
const DOC_TYPES = ["rate_con", "bol", "pod", "photo", "invoice"];

const TABLES = ["documents", "trip_status_history", "trips", "loads", "users", "drivers", "vehicles", "brokers", "cities"];

async function dropSchema(db) {
  for (const t of TABLES) await db.schema.dropTableIfExists(t);
}

async function createSchema(db) {
  if (await db.schema.hasTable("cities")) return;

  await db.schema.createTable("cities", (t) => {
    t.increments("id");
    t.string("name", 80).notNullable();
    t.string("state", 2).notNullable().index();
    t.double("lat").notNullable();
    t.double("lon").notNullable();
  });
  await db.schema.createTable("brokers", (t) => {
    t.increments("id");
    t.string("name", 120).notNullable();
    t.string("mc_number", 20).notNullable().unique();
    t.string("contact_name", 120);
    t.string("email", 120);
    t.string("phone", 30);
    t.integer("payment_terms_days").notNullable().defaultTo(30);
    t.text("notes");
    t.timestamp("created_at").defaultTo(db.fn.now());
  });
  await db.schema.createTable("vehicles", (t) => {
    t.increments("id");
    t.string("unit_number", 20).notNullable().unique();
    t.string("model", 80).notNullable();
    t.integer("cargo_length_in").notNullable();
    t.integer("cargo_width_in").notNullable();
    t.integer("cargo_height_in").notNullable();
    t.integer("max_payload_lb").notNullable();
    t.boolean("is_active").notNullable().defaultTo(true);
  });
  await db.schema.createTable("drivers", (t) => {
    t.increments("id");
    t.string("full_name", 120).notNullable();
    t.string("phone", 30).notNullable();
    t.string("email", 120);
    t.integer("home_city_id").unsigned().notNullable().references("cities.id");
    t.integer("current_city_id").unsigned().notNullable().references("cities.id");
    t.decimal("rate_per_mile", 6, 2).notNullable();
    t.enu("status", DRIVER_STATUSES).notNullable().defaultTo("available");
    t.integer("vehicle_id").unsigned().references("vehicles.id").unique();
  });
  await db.schema.createTable("users", (t) => {
    t.increments("id");
    t.string("email", 120).notNullable().unique();
    t.string("full_name", 120).notNullable();
    t.string("password_hash", 255).notNullable();
    t.enu("role", ROLES).notNullable();
    t.integer("driver_id").unsigned().references("drivers.id");
    t.boolean("is_active").notNullable().defaultTo(true);
    t.timestamp("created_at").defaultTo(db.fn.now());
  });
  await db.schema.createTable("loads", (t) => {
    t.increments("id");
    t.string("reference", 40).notNullable();
    t.integer("broker_id").unsigned().notNullable().references("brokers.id");
    t.enu("source", LOAD_SOURCES).notNullable().defaultTo("DAT");
    t.integer("pickup_city_id").unsigned().notNullable().references("cities.id");
    t.integer("delivery_city_id").unsigned().notNullable().references("cities.id");
    t.datetime("pickup_at").notNullable();
    t.datetime("delivery_at").notNullable();
    t.integer("loaded_miles").notNullable();
    t.integer("weight_lb").notNullable();
    t.integer("pieces").notNullable().defaultTo(1);
    t.integer("length_in").notNullable().defaultTo(48);
    t.integer("width_in").notNullable().defaultTo(40);
    t.integer("height_in").notNullable().defaultTo(48);
    t.decimal("broker_rate", 10, 2).notNullable();
    t.enu("status", LOAD_STATUSES).notNullable().defaultTo("new");
    t.text("notes");
    t.integer("created_by_id").unsigned().notNullable().references("users.id");
    t.datetime("created_at").notNullable();
  });
  await db.schema.createTable("trips", (t) => {
    t.increments("id");
    t.integer("load_id").unsigned().notNullable().unique().references("loads.id");
    t.integer("driver_id").unsigned().notNullable().references("drivers.id");
    t.integer("vehicle_id").unsigned().notNullable().references("vehicles.id");
    t.integer("dispatcher_id").unsigned().notNullable().references("users.id");
    t.integer("deadhead_miles").notNullable();
    t.decimal("broker_rate", 10, 2).notNullable();
    t.decimal("driver_pay", 10, 2).notNullable();
    t.decimal("margin_amount", 10, 2).notNullable();
    t.decimal("margin_percent", 5, 2).notNullable();
    t.enu("status", TRIP_STATUSES).notNullable().defaultTo("booked");
    t.datetime("booked_at").notNullable();
    t.datetime("delivered_at");
    t.datetime("closed_at");
  });
  await db.schema.createTable("trip_status_history", (t) => {
    t.increments("id");
    t.integer("trip_id").unsigned().notNullable().references("trips.id").onDelete("CASCADE");
    t.string("from_status", 20);
    t.string("to_status", 20).notNullable();
    t.integer("changed_by_id").unsigned().notNullable().references("users.id");
    t.datetime("changed_at").notNullable();
    t.string("comment", 255);
  });
  await db.schema.createTable("documents", (t) => {
    t.increments("id");
    t.integer("trip_id").unsigned().notNullable().references("trips.id").onDelete("CASCADE");
    t.enu("doc_type", DOC_TYPES).notNullable();
    t.string("filename", 255).notNullable();
    t.string("stored_path", 255).notNullable();
    t.integer("size_bytes").notNullable();
    t.integer("uploaded_by_id").unsigned().notNullable().references("users.id");
    t.datetime("uploaded_at").notNullable();
  });
}

module.exports = { createSchema, dropSchema, ROLES, DRIVER_STATUSES, LOAD_STATUSES, LOAD_SOURCES, TRIP_STATUSES, DOC_TYPES };

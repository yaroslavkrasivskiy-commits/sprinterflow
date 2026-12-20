// Автентифікація та авторизація.
// Паролі: PBKDF2-SHA256, випадкова сіль, 200 000 ітерацій (RFC 8018).
// Токени: JWT, підпис HMAC-SHA256 (RFC 7519), термін дії TOKEN_TTL_HOURS.
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const cfg = require("./config");
const db = require("./db");
const { HttpError, wrap } = require("./util");

const ITERATIONS = 200_000;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const digest = crypto.pbkdf2Sync(password, salt, ITERATIONS, 32, "sha256").toString("hex");
  return `pbkdf2_sha256$${ITERATIONS}$${salt}$${digest}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored).split("$");
  if (parts.length !== 4) return false;
  const [, iterations, salt, digest] = parts;
  const check = crypto.pbkdf2Sync(password, salt, Number(iterations), 32, "sha256");
  const expected = Buffer.from(digest, "hex");
  return expected.length === check.length && crypto.timingSafeEqual(check, expected);
}

function createToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, cfg.JWT_SECRET, {
    algorithm: "HS256", expiresIn: `${cfg.TOKEN_TTL_HOURS}h`,
  });
}

/** Middleware: перевіряє токен і кладе користувача в req.user. */
const authenticate = wrap(async (req, _res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HttpError(401, "Потрібна автентифікація");
  let payload;
  try {
    payload = jwt.verify(token, cfg.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw new HttpError(401, "Токен недійсний або прострочений");
  }
  const user = await db("users").where({ id: payload.sub }).first();
  if (!user || !user.is_active) throw new HttpError(401, "Користувача не знайдено");
  req.user = user;
  next();
});

/** Middleware: пропускає лише вказані ролі. */
const requireRoles = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "Недостатньо прав доступу"));
  next();
};

const staffOnly = requireRoles("admin", "dispatcher");
const adminOnly = requireRoles("admin");

module.exports = { hashPassword, verifyPassword, createToken, authenticate, requireRoles, staffOnly, adminOnly };

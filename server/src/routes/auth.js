const express = require("express");
const db = require("../db");
const S = require("../schemas");
const repo = require("../repo");
const { createToken, verifyPassword, authenticate } = require("../security");
const { HttpError, wrap } = require("../util");

const router = express.Router();

// POST /api/auth/login — вхід у систему
router.post("/auth/login", wrap(async (req, res) => {
  const data = S.parse(S.login, req.body);
  const user = await db("users").where({ email: data.email }).first();
  if (!user || !repo.bool(user.is_active) || !verifyPassword(data.password, user.password_hash)) {
    throw new HttpError(401, "Невірний email або пароль");
  }
  res.json({ access_token: createToken(user), token_type: "bearer", user: repo.userOut(user) });
}));

// GET /api/auth/me — поточний користувач
router.get("/auth/me", authenticate, (req, res) => res.json(repo.userOut(req.user)));

// GET /api/cities — довідник міст
router.get("/cities", authenticate, wrap(async (req, res) => {
  const q = db("cities").orderBy(["state", "name"]);
  if (req.query.q) q.where("name", "like", `%${req.query.q}%`);
  res.json((await q).map(repo.cityOut));
}));

module.exports = router;

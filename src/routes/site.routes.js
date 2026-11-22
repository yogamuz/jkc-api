const express = require("express");
const {
  getPublic,
  getSettings,
  updateSettings,
} = require("../controllers/site.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();

// ── Public (tanpa login) — untuk halaman harga customer ────
router.get("/public", getPublic);

// ── Owner only ────────────────────────────────────────────
router.get("/settings", protect, requireRole("owner"), getSettings);
router.put("/settings", protect, requireRole("owner"), updateSettings);

module.exports = router;
const express = require("express");
const {
  getAll,
  getOne,
  create,
  update,
  remove,
  addColumn,
  removeColumn,
  updateRates,
  syncAdminFee,
  getPublicRates,
  getWorkerRates,
} = require("../controllers/season.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();
// ── Public (tanpa login) — untuk halaman harga customer ────
router.get("/public/rates", getPublicRates);
router.get("/worker/rates", protect, getWorkerRates);
// semua route season butuh login
router.use(protect, requireRole("owner", "admin"));

// ── Season CRUD ───────────────────────────────────────────
router.get("/", getAll);
router.get("/:id", getOne);
router.post("/", requireRole("owner"), create);
router.patch("/:id", requireRole("owner"), update);
router.delete("/:id", requireRole("owner"), remove);

// ── Kolom Dinamis ─────────────────────────────────────────
router.post("/:id/columns", requireRole("owner"), addColumn);
router.delete("/:id/columns/:key", requireRole("owner"), removeColumn);

// ── Rate Config ───────────────────────────────────────────
router.put("/:id/rates", requireRole("owner"), updateRates);
router.post("/:id/sync-admin-fee", requireRole("owner"), syncAdminFee);

module.exports = router;
const express = require("express");
const {
  getAll,
  getOne,
  create,
  createBatch,
  seasonAnalytics,
  orderTrend,
  update,
  remove,
  markPaid,
  markAdminFeePaid,
  summary,
  workerSummary,
  notifyTelegram,
} = require("../controllers/order.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();

router.use(protect, requireRole("owner", "admin"));

// ── Summary (harus sebelum /:id supaya tidak konflik) ─────
router.get("/summary", summary);
router.get("/analytics", seasonAnalytics);
router.get("/trend", requireRole("owner"), orderTrend);
router.get("/workers/summary", workerSummary);

// ── Order CRUD ────────────────────────────────────────────
router.get("/", getAll);
router.get("/:id", getOne);
router.post("/", create);
router.post("/batch", createBatch);
router.patch("/:id", update);
router.delete("/:id", remove);

// ── Worker Paid Status ────────────────────────────────────
router.patch("/:id/workers/:workerName/paid", markPaid);
router.patch("/:id/workers/:workerName/admin-paid", requireRole("owner"), markAdminFeePaid);

// ── Telegram ──────────────────────────────────────────────
router.post("/:id/notify-telegram", notifyTelegram);
module.exports = router;

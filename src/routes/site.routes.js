const express = require("express");
const {
  getPublic,
  getSettings,
  updateSettings,
  uploadAvatar,
  uploadLinkIcon,
  trackLinkClick,
  getLinkClicks,
  resetLinkClicks,
} = require("../controllers/site.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");
const upload = require("../config/multer");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");

const router = express.Router();

// Batasi pencatatan klik per IP supaya angka tidak bisa di-spam
const linkClickLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  // Di Vercel IP asli pengunjung ada di x-real-ip (diisi Vercel, tidak bisa dipalsukan client)
  keyGenerator: (req) => ipKeyGenerator(req.headers["x-real-ip"] || req.ip || ""),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Terlalu banyak klik. Coba lagi sebentar." },
});

// ── Analytics klik halaman link ────
// sendBeacon mengirim body sebagai text/plain, jadi diparse sebagai teks
router.post(
  "/public/link-click",
  linkClickLimiter,
  express.text({ limit: "1kb" }),
  trackLinkClick,
);
router.get("/link-clicks", protect, requireRole("owner"), getLinkClicks);
router.delete("/link-clicks", protect, requireRole("owner"), resetLinkClicks);

// ── Public (tanpa login) — untuk halaman link & halaman harga customer ────
router.get("/public", getPublic);

// ── Owner only ────────────────────────────────────────────
router.get("/settings", protect, requireRole("owner"), getSettings);
router.put("/settings", protect, requireRole("owner"), updateSettings);
router.post("/link-icon", protect, requireRole("owner"), upload.single("icon"), uploadLinkIcon);
router.patch(
  "/avatar",
  protect,
  requireRole("owner"),
  upload.single("avatar"),
  uploadAvatar,
);

module.exports = router;

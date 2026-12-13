const express = require("express");
const {
  getPublic,
  getSettings,
  updateSettings,
  uploadAvatar,
  uploadLinkIcon,
} = require("../controllers/site.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");
const upload = require("../config/multer");

const router = express.Router();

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

const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  register, login, logout, getMe, updateNavOrder, changePassword, uploadAvatar,
  getUsers, createUser, updateUserAccess, resetUserPassword, revokeUserSessions, deleteUser,
} = require("../controllers/auth.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");
const upload = require("../config/multer");

const { getActivity, setActivityFeePaid, setActivityFeesPaid } = require("../controllers/accountActivity.controller");

const router = express.Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { message: "Terlalu banyak percobaan login. Coba lagi dalam 15 menit." },
  standardHeaders: true,
  legacyHeaders: false,
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => String(req.user.id),
  message: { message: "Terlalu banyak percobaan ganti password. Coba lagi dalam 15 menit." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Public ────────────────────────────────────────────────
router.post("/register", loginLimiter, register);
router.post("/login", loginLimiter, login);

// ── Protected (semua role) ────────────────────────────────
router.post("/logout", protect, logout);
router.get("/me", protect, getMe);
router.patch("/me/nav-order", protect, updateNavOrder);
router.get("/me/activity/:section", protect, getActivity);
router.patch("/change-password", protect, changePasswordLimiter, changePassword);
router.patch("/avatar", protect, upload.single("avatar"), uploadAvatar);

// ── Owner only ────────────────────────────────────────────
router.get("/users", protect, requireRole("owner"), getUsers);
router.post("/users", protect, requireRole("owner"), createUser);
router.get("/users/:id/activity/:section", protect, requireRole("owner"), getActivity);
router.patch("/users/:id/activity/orders/paid", protect, requireRole("owner"), setActivityFeesPaid);
router.patch("/users/:id/activity/orders/:orderId/paid", protect, requireRole("owner"), setActivityFeePaid);
router.patch("/users/:id/access", protect, requireRole("owner"), updateUserAccess);
router.patch("/users/:id/password", protect, requireRole("owner"), resetUserPassword);
router.post("/users/:id/logout", protect, requireRole("owner"), revokeUserSessions);
router.delete("/users/:id", protect, requireRole("owner"), deleteUser);

module.exports = router;

const express = require("express");
const {
  getAll,
  suggestions,
  create,
  update,
  uploadAvatar,
  remove,
} = require("../controllers/spender.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");
const upload = require("../config/multer");

const router = express.Router();

// Semua route di sini khusus owner
router.use(protect, requireRole("owner"));

router.get("/", getAll);
router.get("/suggestions", suggestions);
router.post("/", create);
router.patch("/:id", update);
router.patch("/:id/avatar", upload.single("avatar"), uploadAvatar);
router.delete("/:id", remove);

module.exports = router;
const express = require("express");
const { getAll, updateMatchPrice, create, update, remove } = require("../controllers/vip.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();

// Semua route di sini khusus owner
router.use(protect, requireRole("owner"));

router.get("/", getAll);
router.put("/match-price", updateMatchPrice);
router.post("/", create);
router.patch("/:id", update);
router.delete("/:id", remove);

module.exports = router;

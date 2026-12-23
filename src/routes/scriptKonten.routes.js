const express = require("express");
const { get, save } = require("../controllers/scriptKonten.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();

// Semua route di sini khusus owner
router.use(protect, requireRole("owner"));

router.get("/", get);
router.put("/", save);

module.exports = router;

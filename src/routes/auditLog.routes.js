const express = require("express");
const { getAll } = require("../controllers/auditLog.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();
router.use(protect, requireRole("owner", "admin"));

router.get("/", getAll);

module.exports = router;
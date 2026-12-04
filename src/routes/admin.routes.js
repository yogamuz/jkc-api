const express = require("express");
const { getAllAdmins, getAdminDetail } = require("../controllers/order.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();
router.use(protect, requireRole("owner", "admin"));

router.get("/", getAllAdmins);
router.get("/:name", getAdminDetail);

module.exports = router;
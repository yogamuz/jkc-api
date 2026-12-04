const express = require("express");
const { getAllWorkers, getWorkerDetail } = require("../controllers/order.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");

const router = express.Router();
router.use(protect, requireRole("owner", "admin"));

router.get("/", getAllWorkers);
router.get("/:name", getWorkerDetail);

module.exports = router;
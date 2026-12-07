const express = require("express");
const { getAllWorkers, getWorkerDetail } = require("../controllers/order.controller");
const { protect, requireRole } = require("../middlewares/auth.middleware");
const upload = require("../config/multer");
const { resolvePayoutWorker, getPayout, updatePayout, getQris, deletePayout } = require("../controllers/workerPayout.controller");

const router = express.Router();
const uploadQris = upload.single("qris");
router.use(protect);

for (const path of ["/me/payout", "/by-name/:name/payout"]) {
  router.get(path, resolvePayoutWorker, getPayout);
  router.delete(path, resolvePayoutWorker, deletePayout);
  router.get(`${path}/qris`, resolvePayoutWorker, getQris);
  router.put(path, resolvePayoutWorker, (req, res, next) => {
    uploadQris(req, res, (err) => {
      if (!err) return next();
      const tooLarge = err.code === "LIMIT_FILE_SIZE";
      return res.status(tooLarge ? 413 : 400).json({
        message: tooLarge ? "Ukuran gambar QRIS maksimal 2 MB." : "Unggah satu gambar QRIS dalam format PNG, JPG, atau WebP.",
      });
    });
  }, updatePayout);
}

router.use(requireRole("owner", "admin"));

router.get("/", getAllWorkers);
router.get("/:name", getWorkerDetail);

module.exports = router;

const Order = require("../models/order.model");
const Season = require("../models/season.model");
const { logAction } = require("./auditLog.service");

/**
 * Terapkan Season.adminFee ke order lama di season yang sama yang fee-nya masih Rp0
 * karena fee season baru diisi setelah order dibuat.
 * - adminInputFee.amount (badge +0 di tabel) : hanya yang masih 0 dan belum dibayar
 * - worker.adminFeeTotal (fee ID admin)      : hanya yang masih 0, punya ID, dan belum dibayar
 * Fee yang sudah terisi / sudah dibayar tidak disentuh, jadi aman dijalankan berulang.
 */
const syncAdminFee = async (seasonId, performedBy = null) => {
  const season = await Season.findById(seasonId);
  if (!season) throw new Error("Season tidak ditemukan.");

  const fee = season.adminFee || 0;
  if (fee <= 0) {
    throw new Error("Isi dan simpan Fee per ID season ini dulu.");
  }

  const orders = await Order.find({
    seasonId: season._id,
    $or: [
      { "adminInputFee.amount": 0, "adminInputFee.paidAt": null },
      {
        workers: {
          $elemMatch: {
            adminFeeTotal: 0,
            isAdminFeePaid: { $ne: true },
            "adminIds.0": { $exists: true },
          },
        },
      },
    ],
  });

  let inputFeeFixed = 0;
  let workerFeeFixed = 0;
  let ordersUpdated = 0;

  for (const order of orders) {
    let touched = false;
    let workerTouched = false;

    if (order.adminInputFee && order.adminInputFee.amount === 0 && !order.adminInputFee.paidAt) {
      order.adminInputFee.amount = fee;
      inputFeeFixed += 1;
      touched = true;
    }

    order.workers.forEach((worker) => {
      if (worker.adminIds.length > 0 && !worker.adminFeeTotal && !worker.isAdminFeePaid) {
        worker.adminFeeTotal = worker.adminIds.length * fee;
        worker.salary = worker.jobSalary + worker.adminFeeTotal;
        workerFeeFixed += 1;
        workerTouched = true;
        touched = true;
      }
    });

    if (!touched) continue;

    if (workerTouched) {
      order.totalWorkerSalary = order.workers.reduce((sum, w) => sum + w.salary, 0);
      order.profit = order.price - order.totalWorkerSalary;
    }

    if (!order.rateSnapshot?.adminFeePerId) {
      order.rateSnapshot = { ...(order.rateSnapshot || {}), adminFeePerId: fee };
    }

    await order.save();
    ordersUpdated += 1;
  }

  await logAction({
    action: "UPDATE",
    entityType: "Season",
    entityId: season._id,
    changes: { adminFeeSynced: { fee, ordersUpdated, inputFeeFixed, workerFeeFixed } },
    performedBy,
  });

  return { fee, ordersUpdated, inputFeeFixed, workerFeeFixed };
};

module.exports = { syncAdminFee };
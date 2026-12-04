const mongoose = require("mongoose");
const User = require("../models/user.model");
const WorkerRegistry = require("../models/workerRegistry.model");
const orderService = require("../services/order.service");

const getLinkedWorker = (user) =>
  user.workerId && WorkerRegistry.findOne({ _id: user.workerId, isActive: true }).select("name");

const getActivity = async (req, res, next) => {
  try {
    const { section } = req.params;
    let { user } = req;
    if (req.params.id) {
      if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID akun tidak valid." });
      user = await User.findById(req.params.id).select("username role workerId workerAccess");
      if (!user) return res.status(404).json({ message: "Akun tidak ditemukan." });
    }
    const allowed = section === "admin" ? user.role === "admin"
      : section === "worker" && user.workerAccess;
    if (!allowed) return res.status(403).json({ message: "Akses ditolak." });

    if (section === "admin") {
      const history = await orderService.getAdminInputHistory(user._id || user.id);
      return res.json({ linked: true, name: user.username, history });
    }

    const worker = await getLinkedWorker(user);
    if (!worker) return res.json({ linked: false });
    const jobs = await orderService.getWorkerDetail(worker.name, null, { matchLegacyName: true });
    return res.json({
      linked: true,
      name: worker.name,
      history: jobs.history.map(({ orderId, seasonId, seasonName, customerName, date, status, jobSalary, isPaid, paidAt }) =>
        ({ orderId, seasonId, seasonName, customerName, date, status, jobSalary, isPaid, paidAt })),
    });
  } catch (err) {
    next(err);
  }
};

const setActivityFeePaid = async (req, res, next) => {
  try {
    const { id, orderId } = req.params;
    const { isPaid } = req.body || {};
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(orderId) || typeof isPaid !== "boolean") {
      return res.status(400).json({ message: "Akun, order, atau status pembayaran tidak valid." });
    }

    const updated = await orderService.markAdminInputFeePaid(orderId, id, isPaid, req.user.id);
    if (!updated) return res.status(404).json({ message: "Fee input untuk akun dan order ini tidak ditemukan." });
    res.json({ isPaid });
  } catch (err) {
    next(err);
  }
};

const setActivityFeesPaid = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { orderIds } = req.body || {};
    if (!mongoose.isObjectIdOrHexString(id) || !Array.isArray(orderIds) ||
        !orderIds.length || !orderIds.every((orderId) => mongoose.isObjectIdOrHexString(orderId))) {
      return res.status(400).json({ message: "Akun atau daftar order tidak valid." });
    }

    const updatedCount = await orderService.markAdminInputFeesPaid([...new Set(orderIds)], id, req.user.id);
    const history = await orderService.getAdminInputHistory(id);
    res.json({ updatedCount, history });
  } catch (err) {
    next(err);
  }
};

module.exports = { getActivity, setActivityFeePaid, setActivityFeesPaid };

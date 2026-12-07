const mongoose = require("mongoose");
const User = require("../models/user.model");
const orderService = require("../services/order.service");
const { readPage } = require("../utils/pagination");
const telegramService = require("../services/telegram.service");
const {
  validateCreateOrder,
  validateUpdateOrder,
} = require("../validation/order.validation");

// Non-owner tidak boleh lihat profit asli -> dikirim sebagai 0
const maskProfit = (order, user, includeOwnAdminFee = false) => {
  if (!order || user?.role === "owner") return order;
  const obj = typeof order.toJSON === "function" ? order.toJSON() : { ...order };
  obj.profit = 0;
  const fee = order.adminInputFee;
  delete obj.adminInputFee;
  if (includeOwnAdminFee && user?.role === "admin" && fee?.amount != null) {
    const accountId = fee.accountId ?? order.createdBy?._id;
    if (accountId != null && String(accountId) === String(user.id)) {
      obj.adminInputFee = { amount: fee.amount };
    }
  }
  return obj;
};

// GET /api/orders?seasonId=xxx&workerName=xxx&status=xxx&dateFrom=xxx&dateTo=xxx
const getAll = async (req, res, next) => {
  try {
    const { seasonId, workerName, status, dateFrom, dateTo } = req.query;
    if (!seasonId)
      return res
        .status(400)
        .json({ message: "seasonId wajib diisi di query." });

    if (req.query.page !== undefined || req.query.limit !== undefined) {
      const { customerName, focusOrderId, anchorId, anchorDate, direction } = req.query;
      const page = Number(req.query.page ?? 1);
      const limit = Number(req.query.limit ?? 25);
      const filters = { workerName, status, dateFrom, dateTo, customerName };
      if (
        !Number.isSafeInteger(page) || page < 1 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100 ||
        !Number.isSafeInteger((page - 1) * limit) ||
        !/^[a-f\d]{24}$/i.test(seasonId) ||
        (focusOrderId !== undefined && !/^[a-f\d]{24}$/i.test(focusOrderId)) ||
        Object.values(filters).some((value) => value !== undefined && typeof value !== "string") ||
        [dateFrom, dateTo].some((value) => value && !Number.isFinite(Date.parse(value)))
      ) {
        return res.status(400).json({ message: "Parameter pagination atau filter tidak valid." });
      }
      const hasAnchor = [anchorId, anchorDate, direction].some((value) => value !== undefined);
      if (hasAnchor && (
        req.query.includeSummary !== "false" || focusOrderId ||
        typeof anchorId !== "string" || !/^[a-f\d]{24}$/i.test(anchorId) ||
        typeof anchorDate !== "string" || !Number.isFinite(Date.parse(anchorDate)) ||
        !["next", "previous"].includes(direction)
      )) return res.status(400).json({ message: "Posisi pagination tidak valid." });
      const result = await orderService.getOrderPage(seasonId, filters, {
        page, limit, focusOrderId, isOwner: req.user?.role === "owner",
        adminAccountId: req.user?.role === "admin" ? req.user.id : undefined,
        includeSummary: req.query.includeSummary !== "false",
        anchor: hasAnchor ? { id: anchorId, date: anchorDate, direction } : undefined,
      });
      const orders = result.orders.map((order) => maskProfit(order, req.user, true));
      const recipientIds = orders.map((order, index) => {
        if (order.adminInputFee?.amount == null) return null;
        const source = result.orders[index];
        return source.adminInputFee.accountId ?? source.createdBy?._id ?? null;
      });
      const uniqueRecipientIds = [...new Set(recipientIds.filter(Boolean).map(String))];
      const recipients = uniqueRecipientIds.length
        ? await User.find({ _id: { $in: uniqueRecipientIds } }).select("avatar username").lean()
        : [];
      const recipientsById = new Map(recipients.map(({ _id, avatar, username }) => [String(_id), { avatar, username }]));
      return res.json({
        data: orders.map((order, index) => {
          if (order.adminInputFee?.amount == null) return order;
          const data = typeof order.toJSON === "function" ? order.toJSON() : order;
          return { ...data, adminInputFeeRecipient: recipientsById.get(String(recipientIds[index])) ?? null };
        }),
        page: result.page,
        summary: result.summary,
      });
    }

    const orders = await orderService.getOrdersBySeason(seasonId, {
      workerName,
      status,
      dateFrom,
      dateTo,
    });

    res.json({ data: orders.map((o) => maskProfit(o, req.user)) });
  } catch (err) {
    next(err);
  }
};

// GET /api/orders/:id
const getOne = async (req, res, next) => {
  try {
    const order = await orderService.getOrderById(req.params.id);
    res.json({ data: maskProfit(order, req.user) });
  } catch (err) {
    next(err);
  }
};

const orderForUser = (body, user) => {
  if (user.role === "owner" || !Array.isArray(body.workers)) return body;
  return {
    ...body,
    workers: body.workers.map((worker) => {
      const { adminIds, isAdminFeePaid, adminFeePaidAt, ...assignment } = worker;
      return assignment;
    }),
  };
};

const getFeeAdminId = async (body, user) => {
  if (user.role !== "owner" || body.feeAdminId === undefined) return undefined;
  if (body.feeAdminId === null) return null;
  if (!mongoose.isObjectIdOrHexString(body.feeAdminId) ||
      !await User.exists({ _id: body.feeAdminId, role: "admin" })) {
    throw Object.assign(new Error("Pilih akun admin yang valid untuk fee input."), { statusCode: 400 });
  }
  return body.feeAdminId;
};

const createOrderForUser = async (body, user) => orderService.createOrder({
  ...orderForUser(body, user),
  createdBy: user.id,
  trackAdminInput: user.role === "admin",
  feeAdminId: await getFeeAdminId(body, user),
  updatedBy: user.id,
});

// POST /api/orders
const create = async (req, res, next) => {
  try {
    const errors = validateCreateOrder(req.body);
    if (errors.length)
      return res.status(400).json({ message: errors.join(" ") });

    const order = await createOrderForUser(req.body, req.user);
    res.status(201).json({
      message: "Order berhasil dibuat.",
      data: maskProfit(order, req.user),
    });
  } catch (err) {
    next(err);
  }
};

const createBatch = async (req, res) => {
  const { rows } = req.body || {};
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 20)
    return res.status(400).json({ message: "Kirim antara 1 dan 20 order per batch." });

  const data = [];
  for (const body of rows) {
    try {
      const errors = body && typeof body === "object" && !Array.isArray(body)
        ? validateCreateOrder(body)
        : ["Format order tidak valid."];
      if (errors.length) {
        data.push({ ok: false, message: errors.join(" ") });
        continue;
      }
      await createOrderForUser(body, req.user);
      data.push({ ok: true });
    } catch {
      data.push({ ok: false, message: "Order gagal dibuat. Cek daftar order sebelum mencoba lagi." });
    }
  }
  return res.json({ data });
};

const seasonAnalytics = async (req, res, next) => {
  try {
    const { seasonId } = req.query;
    if (!/^[a-f\d]{24}$/i.test(seasonId || ""))
      return res.status(400).json({ message: "seasonId tidak valid." });
    const data = await orderService.getSeasonAnalytics(seasonId, req.user.role === "owner");
    return res.json({ data });
  } catch (err) {
    next(err);
  }
};

const orderTrend = async (req, res, next) => {
  const { seasonId, timeZone = "UTC" } = req.query;
  if (typeof seasonId !== "string" || (seasonId !== "ALL" && !/^[a-f\d]{24}$/i.test(seasonId)))
    return res.status(400).json({ message: "seasonId tidak valid." });
  if (typeof timeZone !== "string" || !/^[A-Za-z][A-Za-z0-9_+\/-]*$/.test(timeZone))
    return res.status(400).json({ message: "Zona waktu tidak valid." });
  try {
    new Intl.DateTimeFormat("id-ID", { timeZone });
  } catch {
    return res.status(400).json({ message: "Zona waktu tidak valid." });
  }
  try {
    const data = await orderService.getOrderTrend(seasonId, timeZone);
    return res.json({ data });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/orders/:id
const update = async (req, res, next) => {
  try {
    const errors = validateUpdateOrder(req.body);
    if (errors.length)
      return res.status(400).json({ message: errors.join(" ") });

    const order = await orderService.updateOrder(req.params.id, {
      ...orderForUser(req.body, req.user),
      feeAdminId: await getFeeAdminId(req.body, req.user),
      updatedBy: req.user.id,
    });
    res.json({
      message: "Order berhasil diupdate.",
      data: maskProfit(order, req.user),
    });
  } catch (err) {
    if (["VersionError", "DocumentNotFoundError"].includes(err.name)) {
      return res.status(409).json({ message: "Order berubah. Muat ulang sebelum menyimpan." });
    }
    next(err);
  }
};

// DELETE /api/orders/:id
const remove = async (req, res, next) => {
  try {
    const result = await orderService.deleteOrder(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// PATCH /api/orders/:id/workers/:workerName/paid
const markPaid = async (req, res, next) => {
  try {
    const { isPaid } = req.body;
    if (typeof isPaid !== "boolean")
      return res
        .status(400)
        .json({ message: "isPaid harus boolean (true/false)." });

    const order = await orderService.markWorkerPaid(
      req.params.id,
      req.params.workerName,
      isPaid,
      req.user.id,
    );
    res.json({
      message: `Gaji worker berhasil di-mark sebagai ${isPaid ? "PAID" : "UNPAID"}.`,
      data: maskProfit(order, req.user),
    });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/orders/:id/workers/:workerName/admin-paid
const markAdminFeePaid = async (req, res, next) => {
  try {
    const { isPaid } = req.body;
    if (typeof isPaid !== "boolean")
      return res
        .status(400)
        .json({ message: "isPaid harus boolean (true/false)." });

    const order = await orderService.markAdminFeePaid(
      req.params.id,
      req.params.workerName,
      isPaid,
      req.user.id,
    );
    res.json({
      message: `Fee admin berhasil di-mark sebagai ${isPaid ? "PAID" : "UNPAID"}.`,
      data: maskProfit(order, req.user),
    });
  } catch (err) {
    if (["VersionError", "DocumentNotFoundError"].includes(err.name)) {
      return res.status(409).json({ message: "Data ID berubah. Muat ulang sebelum mengubah status pembayaran." });
    }
    next(err);
  }
};

// GET /api/orders/summary?seasonId=xxx
const summary = async (req, res, next) => {
  try {
    if (req.user.role !== "owner")
      return res.status(403).json({
        message:
          "Akses ditolak. Hanya owner yang bisa melihat ringkasan keuangan.",
      });

    const { seasonId } = req.query;
    if (!seasonId)
      return res
        .status(400)
        .json({ message: "seasonId wajib diisi di query." });

    const data = await orderService.getSeasonSummary(seasonId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// GET /api/orders/workers/summary?seasonId=xxx
const workerSummary = async (req, res, next) => {
  try {
    const { seasonId } = req.query;
    if (!seasonId)
      return res
        .status(400)
        .json({ message: "seasonId wajib diisi di query." });

    const data = await orderService.getWorkerSalarySummary(seasonId);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};
// GET /api/dashboard/summary
const dashboardSummary = async (req, res, next) => {
  try {
    const data = await orderService.getDashboardSummary();

    if (req.user.role !== "owner") {
      const { totalOmset, totalGaji, totalProfit, ...rest } = data;
      return res.json({ data: rest });
    }

    res.json({ data });
  } catch (err) {
    next(err);
  }
};
// GET /api/workers?seasonId=xxx (opsional)
const getAllWorkers = async (req, res, next) => {
  try {
    const { seasonId } = req.query;
    const data = await orderService.getAllWorkers(seasonId || null);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// GET /api/workers/:name?seasonId=xxx (opsional)
const getWorkerDetail = async (req, res, next) => {
  try {
    const { page, paidFilter = "ALL", pageSize } = req.query;
    if (page !== undefined && !["ALL", "PAID", "UNPAID"].includes(paidFilter))
      return res.status(400).json({ message: "Filter pembayaran tidak valid." });
    if (page !== undefined && pageSize !== undefined && !["10", "25", "50", "100"].includes(pageSize))
      return res.status(400).json({ message: "Jumlah order per halaman tidak valid." });
    const { seasonId } = req.query;
    const data = await orderService.getWorkerDetail(
      req.params.name,
      seasonId || null,
      page === undefined ? undefined : { page: readPage(page), paidFilter, pageSize: pageSize && Number(pageSize) },
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// GET /api/admins?seasonId=xxx (opsional)
const getAllAdmins = async (req, res, next) => {
  try {
    const { seasonId } = req.query;
    const data = await orderService.getAllAdmins(seasonId || null);
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// GET /api/admins/:name?seasonId=xxx (opsional)
const getAdminDetail = async (req, res, next) => {
  try {
    const { page } = req.query;
    const { seasonId } = req.query;
    const data = await orderService.getAdminDetail(
      req.params.name,
      seasonId || null,
      page === undefined ? undefined : { page: readPage(page) },
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// POST /api/orders/:id/notify-telegram
const notifyTelegram = async (req, res, next) => {
  try {
    const data = await telegramService.sendJobToTelegram(req.params.id);
    res.json({ message: "Job berhasil dikirim ke Telegram.", data });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAll,
  getOne,
  create,
  createBatch,
  seasonAnalytics,
  orderTrend,
  update,
  remove,
  markPaid,
  markAdminFeePaid,
  summary,
  workerSummary,
  getWorkerDetail,
  getAllWorkers,
  getAllAdmins,
  getAdminDetail,
  dashboardSummary,
  notifyTelegram,
};

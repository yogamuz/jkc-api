const AuditLog = require("../models/auditlog.model");
const Order = require("../models/order.model");
const User = require("../models/user.model");
const { PAGE_SIZE, getPageInfo } = require("../utils/pagination");

const diffFields = (before = {}, after = {}, fields = []) => {
  const changes = {};
  fields.forEach((key) => {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changes[key] = { from: before[key], to: after[key] };
    }
  });
  return Object.keys(changes).length ? changes : null;
};

const logAction = async ({ action, entityType, entityId, changes, performedBy }) => {
  try {
    await AuditLog.create({ action, entityType, entityId, changes, performedBy });
  } catch (err) {
    console.error("Gagal mencatat audit log:", err.message);
  }
};

const getLogs = async (filters = {}, requestedPage) => {
  const query = {};
  if (filters.entityType) query.entityType = filters.entityType;
  if (filters.entityId) query.entityId = filters.entityId;
  if (filters.performedBy) query.performedBy = filters.performedBy;
  if (filters.actorRole) {
    const actorQuery = { role: filters.actorRole };
    if (filters.performedBy) actorQuery._id = filters.performedBy;
    const actors = await User.find(actorQuery).select("_id").lean();
    query.performedBy = { $in: actors.map((actor) => actor._id) };
  }
  if (filters.dateFrom || filters.dateTo) {
    query.createdAt = {};
    if (filters.dateFrom) query.createdAt.$gte = new Date(filters.dateFrom);
    if (filters.dateTo) query.createdAt.$lte = new Date(filters.dateTo);
  }
  const logs = AuditLog.find(query)
    .populate("performedBy", "avatar username")
    .sort(requestedPage ? { createdAt: -1, _id: -1 } : { createdAt: -1 });
  if (requestedPage === undefined) return logs;
  const total = await AuditLog.countDocuments(query);
  const { page, totalPages, offset } = getPageInfo(requestedPage, total);
  const entries = await logs.skip(offset).limit(PAGE_SIZE).lean();
  const orderIds = entries.filter((entry) => entry.entityType === "Order").map((entry) => entry.entityId);
  const orders = orderIds.length
    ? await Order.find({ _id: { $in: orderIds } }).select("customerName").lean()
    : [];
  const customerNames = new Map(orders.map((order) => [String(order._id), order.customerName]));
  const data = entries.map((entry) => {
    if (entry.entityType !== "Order") return entry;
    const customerName = entry.changes?.customerName;
    const entityName = (typeof customerName === "string" ? customerName : customerName?.to)
      || customerNames.get(String(entry.entityId));
    return entityName ? { ...entry, entityName } : entry;
  });
  return { data, page, totalPages };
};

module.exports = { diffFields, logAction, getLogs };

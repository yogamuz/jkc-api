const AuditLog = require("../models/auditlog.model");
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
  const data = await logs.skip(offset).limit(PAGE_SIZE);
  return { data, page, totalPages };
};

module.exports = { diffFields, logAction, getLogs };

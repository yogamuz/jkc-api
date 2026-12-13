const auditLogService = require("../services/auditLog.service");
const { readPage } = require("../utils/pagination");

// GET /api/audit-logs?entityType=xxx&entityId=xxx&performedBy=xxx&dateFrom=xxx&dateTo=xxx
const getAll = async (req, res, next) => {
  try {
    if (req.user.role !== "owner")
      return res.status(403).json({
        message: "Akses ditolak. Hanya owner yang bisa melihat history log.",
      });

    const { entityType, entityId, performedBy, actorRole, dateFrom, dateTo } = req.query;
    if (actorRole !== undefined && actorRole !== "admin" && actorRole !== "owner") {
      return res.status(400).json({ message: "Filter peran harus Admin atau Owner." });
    }
    const page = req.query.page === undefined ? undefined : readPage(req.query.page);
    const data = await auditLogService.getLogs({
      entityType, entityId, performedBy, actorRole, dateFrom, dateTo,
    }, page);
    res.json(page === undefined ? { data } : data);
  } catch (err) {
    next(err);
  }
};

module.exports = { getAll };

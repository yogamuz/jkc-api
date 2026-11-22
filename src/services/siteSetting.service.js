const SiteSetting = require("../models/siteSetting.model");
const { logAction } = require("./auditLog.service");

const fail = (message, statusCode) => {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
};

// Ambil dokumen setting; kalau belum ada dibuat dengan nilai default.
const getSettings = async () => {
  let doc = await SiteSetting.findOne();
  if (!doc) doc = await SiteSetting.create({});
  return doc;
};

const updateSettings = async (body = {}, userId) => {
  const doc = await getSettings();
  const before = doc.toJSON();

  if (body.announcementText !== undefined) doc.announcementText = body.announcementText;
  if (body.spenderTitle !== undefined) doc.spenderTitle = body.spenderTitle;
  if (body.waNumber !== undefined) {
    const digits = String(body.waNumber).replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 16) {
      throw fail("Nomor WhatsApp tidak valid. Pakai format 62xxxxxxxxxx.", 400);
    }
    doc.waNumber = digits;
  }
  doc.updatedBy = userId;
  await doc.save();

  await logAction({
    action: "UPDATE",
    entityType: "SiteSetting",
    entityId: doc._id,
    changes: {
      announcementText: { from: before.announcementText, to: doc.announcementText },
      waNumber: { from: before.waNumber, to: doc.waNumber },
      spenderTitle: { from: before.spenderTitle, to: doc.spenderTitle },
    },
    performedBy: userId,
  });
  return doc;
};

module.exports = { getSettings, updateSettings };
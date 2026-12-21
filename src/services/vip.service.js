const Vip = require("../models/vip.model");
const { getSettings } = require("./siteSetting.service");
const { logAction } = require("./auditLog.service");

const fail = (message, statusCode) => {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
};

const FIELDS = ["name", "mlId", "donate", "note", "status", "date", "matchPlayed", "matchTotal"];
const STATUSES = ["PENDING", "PROCESS", "DONE"];

// Ambil field yang diizinkan saja. `partial` = update (field boleh tidak dikirim).
const clean = (body = {}, partial = false) => {
  const out = {};
  if (!partial || body.name !== undefined) {
    out.name = String(body.name ?? "").trim();
    if (!out.name) throw fail("Nama wajib diisi.", 400);
  }
  if (!partial || body.mlId !== undefined) {
    out.mlId = String(body.mlId ?? "").trim();
    if (!out.mlId) throw fail("ID ML wajib diisi.", 400);
  }
  if (!partial || body.donate !== undefined) {
    out.donate = Number(body.donate);
    if (!Number.isSafeInteger(out.donate) || out.donate < 0)
      throw fail("Donate harus angka rupiah, mis. 50000.", 400);
  }
  if (body.note !== undefined) out.note = String(body.note ?? "").trim();
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) throw fail("Status tidak valid.", 400);
    out.status = body.status;
  }
  if (body.date !== undefined) {
    out.date = new Date(body.date);
    if (Number.isNaN(out.date.getTime())) throw fail("Tanggal tidak valid.", 400);
  }
  if (body.matchPlayed !== undefined) {
    out.matchPlayed = Number(body.matchPlayed);
    if (!Number.isSafeInteger(out.matchPlayed) || out.matchPlayed < 0)
      throw fail("Jumlah match dimainkan tidak valid.", 400);
  }
  // Kosong / null = ikut harga per match
  if (body.matchTotal !== undefined) {
    if (body.matchTotal === null || body.matchTotal === "") out.matchTotal = null;
    else {
      out.matchTotal = Number(body.matchTotal);
      if (!Number.isSafeInteger(out.matchTotal) || out.matchTotal < 0)
        throw fail("Jumlah match tidak valid.", 400);
    }
  }
  return out;
};

const listVips = async () => {
  const [data, settings] = await Promise.all([Vip.find().sort({ date: 1, createdAt: 1 }), getSettings()]);
  return { data, matchPrice: settings.vipMatchPrice };
};

// Ubah harga donate per 1 match
const updateMatchPrice = async (value, userId) => {
  const price = Number(value);
  if (!Number.isSafeInteger(price) || price < 1)
    throw fail("Harga per match harus angka rupiah, mis. 5000.", 400);
  const doc = await getSettings();
  const from = doc.vipMatchPrice;
  if (from === price) return price;
  doc.vipMatchPrice = price;
  doc.updatedBy = userId;
  await doc.save();
  await logAction({
    action: "UPDATE",
    entityType: "SiteSetting",
    entityId: doc._id,
    changes: { vipMatchPrice: { from, to: price } },
    performedBy: userId,
  });
  return price;
};

const createVip = async (body, userId) => {
  const doc = await Vip.create(clean(body));
  await logAction({
    action: "CREATE",
    entityType: "Vip",
    entityId: doc._id,
    changes: { name: { from: null, to: doc.name } },
    performedBy: userId,
  });
  return doc;
};

const updateVip = async (id, body, userId) => {
  const doc = await Vip.findById(id);
  if (!doc) throw fail("VIP tidak ditemukan.", 404);
  const data = clean(body, true);
  const changes = {};
  FIELDS.forEach((k) => {
    const same = k === "date" ? data[k]?.getTime() === doc[k]?.getTime() : data[k] === doc[k];
    if (data[k] !== undefined && !same) {
      changes[k] = { from: doc[k], to: data[k] };
      doc[k] = data[k];
    }
  });
  if (!Object.keys(changes).length) return doc;
  await doc.save();
  await logAction({
    action: "UPDATE",
    entityType: "Vip",
    entityId: doc._id,
    changes,
    performedBy: userId,
  });
  return doc;
};

const deleteVip = async (id, userId) => {
  const doc = await Vip.findByIdAndDelete(id);
  if (!doc) throw fail("VIP tidak ditemukan.", 404);
  await logAction({
    action: "DELETE",
    entityType: "Vip",
    entityId: doc._id,
    changes: { name: { from: doc.name, to: null } },
    performedBy: userId,
  });
};

module.exports = { listVips, updateMatchPrice, createVip, updateVip, deleteVip };

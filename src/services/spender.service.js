const Spender = require("../models/spender.model");
const Order = require("../models/order.model");
const Season = require("../models/season.model");
const cloudinary = require("../config/cloudinary");
const { logAction } = require("./auditLog.service");

const fail = (message, statusCode) => {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
};

const norm = (s) => String(s || "").trim().toUpperCase();

const cleanAliases = (aliases) => [
  ...new Set((Array.isArray(aliases) ? aliases : []).map(norm).filter(Boolean)),
];

const cleanSocials = (socials) =>
  (Array.isArray(socials) ? socials : [])
    .map((s) => ({
      platform: String(s?.platform || "").trim(),
      url: String(s?.url || "").trim(),
    }))
    .filter((s) => s.platform && s.url);

// Season yang dipakai untuk ranking = season aktif terbaru (sama dengan halaman harga)
const getActiveSeasonId = async () => {
  const season = await Season.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .select("_id");
  return season ? season._id : null;
};

// Total belanja per nama customer (case-insensitive) dalam satu season.
// Hasil: Map<NAMA_UPPER, { total, orders }>
const totalsByName = async (seasonId) => {
  const rows = await Order.aggregate([
    { $match: { seasonId } },
    {
      $group: {
        _id: { $toUpper: { $trim: { input: "$customerName" } } },
        total: { $sum: "$price" },
        orders: { $sum: 1 },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, { total: r.total, orders: r.orders }]));
};

// Hitung total tiap profil: nama + semua alias digabung.
// Satu nama order hanya dihitung untuk satu profil (profil paling lama menang).
const withTotals = (profiles, totals) => {
  const claimed = new Set();
  return profiles.map((p) => {
    let total = 0;
    let orders = 0;
    [norm(p.name), ...p.aliases.map(norm)].forEach((key) => {
      if (!key || claimed.has(key)) return;
      claimed.add(key);
      const t = totals.get(key);
      if (t) {
        total += t.total;
        orders += t.orders;
      }
    });
    return { profile: p, total, orders };
  });
};

const loadProfiles = () => Spender.find().sort({ createdAt: 1 });

// ── Owner: daftar profil + total season aktif + rank ─────────
const listSpenders = async () => {
  const seasonId = await getActiveSeasonId();
  const profiles = await loadProfiles();
  const totals = seasonId ? await totalsByName(seasonId) : new Map();
  const rows = withTotals(profiles, totals).map(({ profile, total, orders }) => ({
    ...profile.toJSON(),
    total,
    orders,
  }));
  rows.sort((a, b) => b.total - a.total);
  return rows;
};

// Saran nama customer dari order season aktif yang belum terhubung ke profil manapun
const suggestNames = async () => {
  const seasonId = await getActiveSeasonId();
  if (!seasonId) return [];
  const profiles = await loadProfiles();
  const used = new Set(profiles.flatMap((p) => [norm(p.name), ...p.aliases.map(norm)]));
  const totals = await totalsByName(seasonId);
  return [...totals.entries()]
    .filter(([name]) => name && !used.has(name))
    .sort((a, b) => b[1].total - a[1].total)
    .slice(0, 30)
    .map(([name, t]) => ({ name, total: t.total, orders: t.orders }));
};

// ── Publik: top 3 yang ditampilkan ───────────────────────────
const getPublicTopSpenders = async () => {
  const seasonId = await getActiveSeasonId();
  if (!seasonId) return [];
  const profiles = await loadProfiles();
  const totals = await totalsByName(seasonId);
  return withTotals(profiles, totals)
    .filter(({ profile, total }) => profile.isVisible && total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3)
    .map(({ profile, total }, i) => ({
      rank: i + 1,
      name: profile.displayName || profile.name,
      avatar: profile.avatar,
      socials: profile.socials,
      total: profile.showAmount ? total : null,
    }));
};

// ── CRUD ─────────────────────────────────────────────────────
const createSpender = async (body = {}, userId) => {
  const name = String(body.name || "").trim();
  if (!name) throw fail("Nama spender wajib diisi.", 400);
  const doc = await Spender.create({
    name,
    displayName: String(body.displayName || "").trim(),
    aliases: cleanAliases(body.aliases),
    socials: cleanSocials(body.socials),
    isVisible: body.isVisible !== false,
    showAmount: body.showAmount === true,
  });
  await logAction({
    action: "CREATE",
    entityType: "Spender",
    entityId: doc._id,
    changes: { name: { from: null, to: doc.name } },
    performedBy: userId,
  });
  return doc;
};

const updateSpender = async (id, body = {}, userId) => {
  const doc = await Spender.findById(id);
  if (!doc) throw fail("Spender tidak ditemukan.", 404);
  const before = doc.toJSON();

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw fail("Nama spender wajib diisi.", 400);
    doc.name = name;
  }
  if (body.displayName !== undefined) doc.displayName = String(body.displayName).trim();
  if (body.aliases !== undefined) doc.aliases = cleanAliases(body.aliases);
  if (body.socials !== undefined) doc.socials = cleanSocials(body.socials);
  if (body.isVisible !== undefined) doc.isVisible = !!body.isVisible;
  if (body.showAmount !== undefined) doc.showAmount = !!body.showAmount;
  await doc.save();

  const after = doc.toJSON();
  const changes = {};
  ["name", "displayName", "aliases", "socials", "isVisible", "showAmount"].forEach((k) => {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      changes[k] = { from: before[k], to: after[k] };
    }
  });
  if (Object.keys(changes).length) {
    await logAction({
      action: "UPDATE",
      entityType: "Spender",
      entityId: doc._id,
      changes,
      performedBy: userId,
    });
  }
  return doc;
};

const destroyAvatar = async (url) => {
  if (!url) return;
  const filename = url.split("/").pop().split(".")[0];
  await cloudinary.uploader.destroy(`jokicalm/spenders/${filename}`).catch(() => {});
};

const setAvatar = async (id, file, userId) => {
  if (!file) throw fail("File gambar wajib diupload.", 400);
  const doc = await Spender.findById(id);
  if (!doc) throw fail("Spender tidak ditemukan.", 404);

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "jokicalm/spenders",
        transformation: [{ width: 300, height: 300, crop: "fill", gravity: "face" }],
      },
      (error, r) => (error ? reject(error) : resolve(r)),
    );
    stream.end(file.buffer);
  });

  await destroyAvatar(doc.avatar);
  doc.avatar = result.secure_url;
  await doc.save();
  await logAction({
    action: "UPDATE",
    entityType: "Spender",
    entityId: doc._id,
    changes: { avatar: { from: null, to: "(diganti)" } },
    performedBy: userId,
  });
  return doc;
};

const deleteSpender = async (id, userId) => {
  const doc = await Spender.findById(id);
  if (!doc) throw fail("Spender tidak ditemukan.", 404);
  await destroyAvatar(doc.avatar);
  await doc.deleteOne();
  await logAction({
    action: "DELETE",
    entityType: "Spender",
    entityId: doc._id,
    changes: { name: { from: doc.name, to: null } },
    performedBy: userId,
  });
};

module.exports = {
  listSpenders,
  suggestNames,
  getPublicTopSpenders,
  createSpender,
  updateSpender,
  setAvatar,
  deleteSpender,
};
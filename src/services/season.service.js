const Season = require("../models/season.model");
const Order = require("../models/order.model");
const { logAction, diffFields } = require("./auditLog.service");

const getAllSeasons = async () => {
  return Season.find().sort({ createdAt: -1 }).select("-__v");
};

const getSeasonById = async (id) => {
  const season = await Season.findById(id).select("-__v");
  if (!season) throw new Error("Season tidak ditemukan.");
  return season;
};

const createSeason = async (data, performedBy = null) => {
  const { name, label, rates, extraColumns, adminFee, startDate, endDate, isActive } =
    data;

  const exists = await Season.findOne({ name: name.trim().toUpperCase() });
  if (exists) throw new Error(`Season "${name.toUpperCase()}" sudah ada.`);

  // Kalau pas buat season langsung ada rates, langsung masuk rateHistory dengan effectiveDate hari ini
  const rateHistory =
    rates && rates.length > 0
      ? [{ effectiveDate: new Date(), rates, note: "Rate awal season" }]
      : [];

  const season = await Season.create({
    name: name.trim().toUpperCase(),
    label: label || `Season ${name.trim().toUpperCase()}`,
    rateHistory,
    extraColumns: extraColumns || [],
    adminFee: adminFee || 0,
    startDate: startDate || null,
    endDate: endDate || null,
    isActive: isActive !== false, // tanpa nilai = aktif, seperti sebelumnya
  });

  await logAction({
    action: "CREATE",
    entityType: "Season",
    entityId: season._id,
    changes: null,
    performedBy,
  });

  return season;
};

const updateSeason = async (id, data, performedBy = null) => {
  const season = await Season.findById(id);
  if (!season) throw new Error("Season tidak ditemukan.");

  const before = season.toObject();

  if (data.name !== undefined) {
    const name = String(data.name).trim().toUpperCase();
    if (!name) throw new Error("Nama season wajib diisi.");
    const exists = await Season.findOne({ name, _id: { $ne: season._id } });
    if (exists) throw new Error(`Season "${name}" sudah ada.`);
  }

  const allowed = ["name", "label", "isActive", "adminFee", "startDate", "endDate"];
  allowed.forEach((key) => {
    if (data[key] !== undefined) season[key] = data[key];
  });

  await season.save();

  const changes = diffFields(before, season.toObject(), allowed);
  await logAction({
    action: "UPDATE",
    entityType: "Season",
    entityId: season._id,
    changes,
    performedBy,
  });

  return season;
};

/**
 * Update rate — PUSH entry baru ke rateHistory, tidak replace
 * Rate lama tetap tersimpan untuk referensi order sebelumnya
 */
const updateRates = async (id, rates, note = "", performedBy = null) => {
  const season = await Season.findById(id);
  if (!season) throw new Error("Season tidak ditemukan.");
  if (!Array.isArray(rates)) throw new Error("Rates harus berupa array.");

  season.rateHistory.push({
    effectiveDate: new Date(),
    rates,
    note,
  });

  await season.save();

  await logAction({
    action: "UPDATE",
    entityType: "Season",
    entityId: season._id,
    changes: { rateHistory: { added: rates, note } },
    performedBy,
  });

  return season;
};

/**
 * Ambil rate yang berlaku pada tanggal tertentu
 * Cari rateHistory entry dengan effectiveDate <= targetDate, ambil yang paling dekat
 */
const getRateByDate = (season, targetDate) => {
  const target = new Date(targetDate);
  // set ke akhir hari supaya order hari yang sama dengan rate tetap ketemu
  target.setHours(23, 59, 59, 999);

  const validEntries = season.rateHistory
    .filter((entry) => new Date(entry.effectiveDate) <= target)
    .sort((a, b) => new Date(b.effectiveDate) - new Date(a.effectiveDate));

  if (validEntries.length === 0) return null;
  return validEntries[0].rates;
};

/**
 * Ambil rate aktif saat ini (entry terbaru)
 */
const getActiveRates = (season) => {
  if (!season.rateHistory || season.rateHistory.length === 0) return [];

  const sorted = [...season.rateHistory].sort(
    (a, b) => new Date(b.effectiveDate) - new Date(a.effectiveDate),
  );
  return sorted[0].rates;
};

/**
 * Nama season aktif terbaru (dipakai halaman link untuk tombol "List Harga")
 */
const getActiveSeasonIdentity = () =>
  Season.findOne({ isActive: true })
    .sort({ createdAt: -1 })
    .select("name")
    .lean();

const getActiveSeasonName = async () => {
  const season = await getActiveSeasonIdentity();
  return season ? season.name : null;
};

const findRatesSeason = (seasonName) => (seasonName
  ? Season.findOne({ name: String(seasonName).trim().toUpperCase() })
  : Season.findOne({ isActive: true }).sort({ createdAt: -1 }))
  .select("name label rateHistory");

const validTierPromos = (promos) =>
  (promos || []).filter((promo) => promo.buyQty > 0 && promo.bonusQty > 0);

/**
 * Ambil rate untuk ditampilkan ke publik (customer)
 * - tanpa seasonName : season yang isActive terbaru
 * - dengan seasonName: season dengan nama tsb (mis. "S42"), aktif atau tidak
 * Hanya kirim data tier rates,
 * TANPA adminFee, worker data, atau rate history lama (data sensitif)
 */
const getPublicActiveRates = async (seasonName = null) => {
  const season = await findRatesSeason(seasonName);
  if (!season) return null;

  const rates = getActiveRates(season);

  // ambil effectiveDate dari entry rateHistory paling baru
  // untuk dipakai frontend sebagai penanda "kapan harga terakhir diupdate"
  const latestEntry = [...season.rateHistory].sort(
    (a, b) => new Date(b.effectiveDate) - new Date(a.effectiveDate),
  )[0];

  return {
    seasonName: season.label || season.name,
    updatedAt: latestEntry ? latestEntry.effectiveDate : null,
    rates: rates.map((r) => ({
      tier: r.tier,
      rate_store_joki: r.rate_store_joki,
      rate_store_jokgen: r.rate_store_jokgen,
      promos: validTierPromos(r.promos).map((p) => ({
        service: p.service || "joki",
        buyQty: p.buyQty,
        bonusQty: p.bonusQty,
        price: p.price || 0,
      })),
    })),
  };
};

const getWorkerRates = async (seasonName) => {
  const season = await findRatesSeason(seasonName);
  if (!season) return null;

  return {
    seasonName: season.label || season.name,
    rates: getActiveRates(season).map(({ tier, rate_worker_joki, rate_worker_jokgen, promos }) => ({
      tier, rate_worker_joki, rate_worker_jokgen,
      promos: validTierPromos(promos).map(({ service, buyQty, bonusQty }) => ({
        service: service || "joki", buyQty, bonusQty,
      })),
    })),
  };
};

/**
 * Hitung gaji worker berdasarkan rankBreakdown dan rate pada tanggal order
 * rankBreakdown contoh: { LEGEND: 5, MAWI: 3 }
 * category: "JOKI RANK" atau "JOKI GENDONG"
 */
const calculateWorkerSalary = (rates, rankBreakdown, category) => {
  if (!rates || rates.length === 0) return 0;

  const isGendong = category?.toUpperCase().includes("GENDONG");
  let total = 0;

  for (const [tier, stars] of Object.entries(rankBreakdown)) {
    if (!stars || stars <= 0) continue;

    const rateEntry = rates.find(
      (r) => r.tier.toUpperCase() === tier.toUpperCase(),
    );
    if (!rateEntry) continue;

    const ratePerStar = isGendong
      ? rateEntry.rate_worker_jokgen
      : rateEntry.rate_worker_joki;
    total += ratePerStar * stars;
  }

  return total;
};

const addColumn = async (id, columnData, performedBy = null) => {
  const season = await Season.findById(id);
  if (!season) throw new Error("Season tidak ditemukan.");

  const isDuplicate = season.extraColumns.some(
    (col) => col.key === columnData.key,
  );
  if (isDuplicate)
    throw new Error(`Kolom dengan key "${columnData.key}" sudah ada.`);

  columnData.order = season.extraColumns.length;
  season.extraColumns.push(columnData);
  await season.save();

  await logAction({
    action: "UPDATE",
    entityType: "Season",
    entityId: season._id,
    changes: { columnAdded: columnData.key },
    performedBy,
  });

  return season;
};

const removeColumn = async (id, columnKey, performedBy = null) => {
  const season = await Season.findById(id);
  if (!season) throw new Error("Season tidak ditemukan.");

  const index = season.extraColumns.findIndex((col) => col.key === columnKey);
  if (index === -1) throw new Error(`Kolom "${columnKey}" tidak ditemukan.`);

  season.extraColumns.splice(index, 1);
  await season.save();

  await logAction({
    action: "UPDATE",
    entityType: "Season",
    entityId: season._id,
    changes: { columnRemoved: columnKey },
    performedBy,
  });

  return season;
};

const deleteSeason = async (id, performedBy = null) => {
  const season = await Season.findById(id);
  if (!season) throw new Error("Season tidak ditemukan.");
  // Order menunjuk ke season lewat seasonId; kalau season-nya dihapus, order jadi yatim
  if (await Order.exists({ seasonId: season._id }))
    throw Object.assign(new Error(`Season "${season.name}" masih punya order, tidak bisa dihapus.`), { statusCode: 409 });

  await logAction({
    action: "DELETE",
    entityType: "Season",
    entityId: season._id,
    changes: null,
    performedBy,
  });

  await season.deleteOne();
  return { message: `Season "${season.name}" berhasil dihapus.` };
};

module.exports = {
  getAllSeasons,
  getSeasonById,
  createSeason,
  updateSeason,
  updateRates,
  getRateByDate,
  getActiveRates,
  getActiveSeasonName,
  getActiveSeasonIdentity,
  getPublicActiveRates,
  getWorkerRates,
  calculateWorkerSalary,
  addColumn,
  removeColumn,
  deleteSeason,
};
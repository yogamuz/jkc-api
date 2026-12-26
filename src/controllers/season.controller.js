const seasonService = require("../services/season.service");
const adminFeeSync = require("../services/adminFeeSync.service");
const siteSetting = require("../services/siteSetting.service");
const { validateCreateSeason, validateAddColumn } = require("../validation/season.validation");
const { createTtlCache } = require("../utils/ttlCache");

// Rate publik di-cache 30 detik per instance server
const publicRatesCache = createTtlCache(30 * 1000);

// GET /api/seasons
const getAll = async (req, res, next) => {
  try {
    const seasons = await seasonService.getAllSeasons();
    res.json({ data: seasons });
  } catch (err) {
    next(err);
  }
};

// GET /api/seasons/:id
const getOne = async (req, res, next) => {
  try {
    const season = await seasonService.getSeasonById(req.params.id);
    res.json({ data: season });
  } catch (err) {
    next(err);
  }
};

// GET /api/seasons/public/rates?season=S42  (TANPA auth — untuk halaman harga customer)
// Tanpa query "season" = season aktif.
const getPublicRates = async (req, res, next) => {
  try {
    const seasonName =
      typeof req.query.season === "string" && req.query.season.trim()
        ? req.query.season.trim()
        : null;
    const data = await publicRatesCache((seasonName || "").toUpperCase(), () =>
      seasonService.getPublicActiveRates(seasonName));
    if (!data)
      return res.status(404).json({
        message: seasonName
          ? "Season tidak ditemukan."
          : "Belum ada season aktif.",
      });
    res.json({ data });
  } catch (err) {
    next(err);
  }
};

// GET /api/seasons/worker/rates
const getWorkerRates = async (req, res, next) => {
  try {
    if (!req.user.workerAccess) {
      return res.status(403).json({ message: "Akses worker diperlukan." });
    }
    const seasonName = typeof req.query.season === "string" ? req.query.season.trim() : "";
    const [data, settings] = await Promise.all([
      seasonService.getWorkerRates(seasonName),
      siteSetting.getSettings(),
    ]);
    const packageRates = [
      ["CLASSIC", settings.classicTiers],
      ["MONTAGE", settings.montageTiers],
      ["MABAR", settings.mabarTiers],
      ["RISING STAR", settings.risingTiers],
    ].flatMap(([category, tiers]) =>
      (tiers || [])
        .filter((tier) => tier.isVisible !== false && tier.workerPrice > 0)
        .map(({ name, workerPrice }) => ({ category, name, workerPrice })),
    );
    res.set("Cache-Control", "no-store");
    res.json({ data, packageRates });
  } catch (err) {
    next(err);
  }
};

// POST /api/seasons
const create = async (req, res, next) => {
  try {
    const errors = validateCreateSeason(req.body);
    if (errors.length) return res.status(400).json({ message: errors.join(" ") });

    const season = await seasonService.createSeason(req.body, req.user.id);
    res.status(201).json({ message: "Season berhasil dibuat.", data: season });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/seasons/:id
const update = async (req, res, next) => {
  try {
    const season = await seasonService.updateSeason(req.params.id, req.body, req.user.id);
    res.json({ message: "Season berhasil diupdate.", data: season });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/seasons/:id
const remove = async (req, res, next) => {
  try {
    const result = await seasonService.deleteSeason(req.params.id, req.user.id);
    res.json(result);
  } catch (err) {
    next(err);
  }
};

// POST /api/seasons/:id/columns
const addColumn = async (req, res, next) => {
  try {
    const errors = validateAddColumn(req.body);
    if (errors.length) return res.status(400).json({ message: errors.join(" ") });

    const season = await seasonService.addColumn(req.params.id, req.body, req.user.id);
    res.status(201).json({ message: "Kolom berhasil ditambahkan.", data: season });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/seasons/:id/columns/:key
const removeColumn = async (req, res, next) => {
  try {
    const season = await seasonService.removeColumn(req.params.id, req.params.key, req.user.id);
    res.json({ message: "Kolom berhasil dihapus.", data: season });
  } catch (err) {
    next(err);
  }
};

// PUT /api/seasons/:id/rates
const updateRates = async (req, res, next) => {
  try {
    const { rates, note } = req.body;
    const season = await seasonService.updateRates(req.params.id, rates, note, req.user.id);
    res.json({ message: "Rate berhasil diupdate. History rate lama tetap tersimpan.", data: season });
  } catch (err) {
    next(err);
  }
};

// POST /api/seasons/:id/sync-admin-fee
const syncAdminFee = async (req, res, next) => {
  try {
    const result = await adminFeeSync.syncAdminFee(req.params.id, req.user.id);
    res.json({ message: "Fee admin berhasil diterapkan ke order lama.", data: result });
  } catch (err) {
    next(err);
  }
};

module.exports = { syncAdminFee, getAll, getOne, create, update, remove, addColumn, removeColumn, updateRates, getPublicRates, getWorkerRates };
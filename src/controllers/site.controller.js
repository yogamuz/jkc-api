const siteSetting = require("../services/siteSetting.service");
const spenders = require("../services/spender.service");

// GET /api/site/public  (tanpa login) — teks halaman harga + top spender
const getPublic = async (req, res, next) => {
  try {
    const [settings, top] = await Promise.all([
      siteSetting.getSettings(),
      spenders.getPublicTopSpenders(),
    ]);
    res.json({
      data: {
        announcementText: settings.announcementText,
        waNumber: settings.waNumber,
        spenderTitle: settings.spenderTitle,
        spenders: top,
      },
    });
  } catch (err) {
    next(err);
  }
};

// GET /api/site/settings  (owner)
const getSettings = async (req, res, next) => {
  try {
    res.json({ data: await siteSetting.getSettings() });
  } catch (err) {
    next(err);
  }
};

// PUT /api/site/settings  (owner)
const updateSettings = async (req, res, next) => {
  try {
    const doc = await siteSetting.updateSettings(req.body, req.user.id);
    res.json({ message: "Pengaturan berhasil disimpan.", data: doc });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublic, getSettings, updateSettings };
const siteSetting = require("../services/siteSetting.service");
const spenders = require("../services/spender.service");
const seasonService = require("../services/season.service");

// GET /api/site/public  (tanpa login) â€” halaman link + teks halaman harga + top spender
const getPublic = async (req, res, next) => {
  try {
    const [settings, top, activeSeasonName] = await Promise.all([
      siteSetting.getSettings(),
      spenders.getPublicTopSpenders(),
      seasonService.getActiveSeasonName(),
    ]);
    const s = settings.toJSON();
    res.json({
      data: {
        announcementText: s.announcementText,
        waNumber: s.waNumber,
        spenderTitle: s.spenderTitle,
        spenders: top,
        profileName: s.profileName,
        profileBio: s.profileBio,
        avatar: s.avatar,
        socialIcons: s.socialIcons || [],
        links: (s.links || []).filter((l) => l.isVisible !== false),
        risingTiers: (s.risingTiers || []).filter((t) => t.isVisible !== false),
        activeSeasonName,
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

// PATCH /api/site/avatar  (owner, multipart field "avatar")
const uploadAvatar = async (req, res, next) => {
  try {
    const doc = await siteSetting.setAvatar(req.file, req.user.id);
    res.json({ message: "Avatar berhasil diupload.", data: doc });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublic, getSettings, updateSettings, uploadAvatar };
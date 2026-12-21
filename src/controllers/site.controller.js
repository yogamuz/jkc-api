const siteSetting = require("../services/siteSetting.service");
const spenders = require("../services/spender.service");
const seasonService = require("../services/season.service");
const { createTtlCache } = require("../utils/ttlCache");

// Data halaman publik di-cache 30 detik per instance server
const publicSiteCache = createTtlCache(30 * 1000);

const publicTiers = (tiers = []) =>
  tiers
    .filter((tier) => tier.isVisible !== false)
    .map(({ name, price, icon, isVisible }) => ({ name, price, icon, isVisible }));

const loadPublicSite = async (linkOnly) => {
  const [settings, activeSeason] = await Promise.all([
    siteSetting.getSettings(),
    linkOnly ? seasonService.getActiveSeasonName() : seasonService.getActiveSeasonIdentity(),
  ]);
  const s = settings.toJSON();
  const linkData = {
    waNumber: s.waNumber,
    profileName: s.profileName,
    profileBio: s.profileBio,
    avatar: s.avatar,
    socialIcons: s.socialIcons || [],
    links: (s.links || []).filter((link) => link.isVisible !== false),
    activeSeasonName: linkOnly ? activeSeason : activeSeason?.name ?? null,
  };
  if (linkOnly) return linkData;

  return {
    ...linkData,
    announcementText: s.announcementText,
    spenderTitle: s.spenderTitle,
    spenders: await spenders.getPublicTopSpenders(activeSeason?._id ?? null),
    risingTiers: publicTiers(s.risingTiers || []),
    classicTiers: publicTiers(s.classicTiers || []),
    montageTiers: publicTiers(s.montageTiers || []),
  };
};

const getPublic = async (req, res, next) => {
  const linkOnly = req.query.view === "link";
  try {
    const data = await publicSiteCache(linkOnly ? "link" : "full", () => loadPublicSite(linkOnly));
    res.set("Cache-Control", "no-store");
    res.json({ data });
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

const uploadLinkIcon = async (req, res, next) => {
  try {
    const iconUrl = await siteSetting.uploadLinkIcon(req.file);
    res.json({ iconUrl });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublic, getSettings, updateSettings, uploadAvatar, uploadLinkIcon };

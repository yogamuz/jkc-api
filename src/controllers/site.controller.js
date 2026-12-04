const siteSetting = require("../services/siteSetting.service");
const spenders = require("../services/spender.service");
const seasonService = require("../services/season.service");

const PUBLIC_SITE_TTL_MS = 20_000;
const publicSiteCache = new Map();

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
    risingTiers: (s.risingTiers || []).filter((tier) => tier.isVisible !== false),
  };
};

const getPublic = async (req, res, next) => {
  const linkOnly = req.query.view === "link";
  let entry = publicSiteCache.get(linkOnly);
  if (!entry || (entry.expiresAt && entry.expiresAt <= Date.now())) {
    entry = {};
    publicSiteCache.set(linkOnly, entry);
    entry.result = loadPublicSite(linkOnly).then((data) => {
      entry.expiresAt = Date.now() + PUBLIC_SITE_TTL_MS;
      return data;
    });
  }
  try {
    const data = await entry.result;
    const maxAge = Math.max(0, Math.floor((entry.expiresAt - Date.now()) / 1000));
    res.set("Cache-Control", `public, max-age=${maxAge}`);
    res.json({ data });
  } catch (err) {
    if (publicSiteCache.get(linkOnly) === entry) publicSiteCache.delete(linkOnly);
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
    publicSiteCache.clear();
    res.json({ message: "Pengaturan berhasil disimpan.", data: doc });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/site/avatar  (owner, multipart field "avatar")
const uploadAvatar = async (req, res, next) => {
  try {
    const doc = await siteSetting.setAvatar(req.file, req.user.id);
    publicSiteCache.clear();
    res.json({ message: "Avatar berhasil diupload.", data: doc });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublic, getSettings, updateSettings, uploadAvatar };

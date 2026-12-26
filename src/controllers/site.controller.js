const siteSetting = require("../services/siteSetting.service");
const spenders = require("../services/spender.service");
const seasonService = require("../services/season.service");
const { createTtlCache } = require("../utils/ttlCache");
const linkClicks = require("../services/linkClick.service");

// Data halaman publik di-cache 30 detik per instance server
const publicSiteCache = createTtlCache(30 * 1000);

const publicTiers = (tiers = []) =>
  tiers
    .filter((tier) => tier.isVisible !== false)
    .map(({ name, price, icon, tier, isVisible }) => ({ name, price, icon, tier, isVisible }));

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
    mabarTiers: publicTiers(s.mabarTiers || []),
    terms: s.terms || {},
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
    publicSiteCache.clear(); // perubahan langsung terlihat di halaman publik (instance ini)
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

const uploadLinkIcon = async (req, res, next) => {
  try {
    const iconUrl = await siteSetting.uploadLinkIcon(req.file);
    res.json({ iconUrl });
  } catch (err) {
    next(err);
  }
};

// POST /api/site/public/link-click  (publik, dikirim via sendBeacon -> body text/plain berisi JSON)
const trackLinkClick = async (req, res, next) => {
  try {
    let label = req.body?.label;
    if (typeof req.body === "string") {
      try { label = JSON.parse(req.body).label; } catch { label = null; }
    }
    if (typeof label !== "string" || !label.trim() || label.length > 60)
      return res.status(400).json({ message: "Label tidak valid." });

    // Hanya catat tombol yang memang tampil di halaman link (pakai data cache, tanpa query tambahan)
    const site = await publicSiteCache("link", () => loadPublicSite(true));
    if (!site.links.some((l) => l.label === label && !l.isDisabled))
      return res.status(400).json({ message: "Tombol tidak ditemukan." });

    await linkClicks.recordClick(label);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

// GET /api/site/link-clicks?days=366  (owner)
const getLinkClicks = async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 366, 1), 731);
    res.set("Cache-Control", "no-store");
    res.json({ data: await linkClicks.getDailyClicks(days) });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/site/link-clicks  (owner) — reset semua data klik
const resetLinkClicks = async (req, res, next) => {
  try {
    const deleted = await linkClicks.resetClicks();
    res.json({ message: "Data klik berhasil direset.", deleted });
  } catch (err) {
    next(err);
  }
};

module.exports = { getPublic, getSettings, updateSettings, uploadAvatar, uploadLinkIcon, trackLinkClick, getLinkClicks, resetLinkClicks };

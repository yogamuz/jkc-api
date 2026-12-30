const SiteSetting = require("../models/siteSetting.model");
const cloudinary = require("../config/cloudinary");
const { logAction } = require("./auditLog.service");

const LINK_TYPES = ["link", "pricelist", "wa", "panel"];
const LINK_ACCENT_COLORS = ["yellow", "cyan", "pink", "green"];
const SOCIAL_PLATFORMS = [
  "instagram",
  "tiktok",
  "youtube",
  "whatsapp",
  "telegram",
  "facebook",
];
const RISING_ICONS = ["merah", "emas", "ungu", "biru", "hijau", "coklat"];
const PACKAGE_TIERS = ["GM", "EPIC", "LEGEND", "MAWI", "HONOR", "GLORY", "IMO"];
const TERM_KEYS = ["rank", "gendong", "mabar", "classic", "rising", "montage"];
const MAX_RISING = 20;
const MAX_LINKS = 20;
const MAX_SOCIALS = 8;

const fail = (message, statusCode) => {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
};

// Hanya http(s). Tanpa skema dianggap https. Skema lain (javascript:, data:, dll) ditolak.
const cleanUrl = (raw) => {
  const v = String(raw || "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v.slice(0, 500);
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return "";
  return `https://${v}`.slice(0, 500);
};

// Tombol "panel" boleh berisi beberapa URL donate, dipisah baris baru
const cleanDonateUrls = (raw) =>
  String(raw || "").split(/\s+/).map(cleanUrl).filter(Boolean).join("\n");

const cleanLinkColor = (value) =>
  LINK_ACCENT_COLORS.includes(value) || (typeof value === "string" && /^#[\da-f]{6}$/i.test(value))
    ? value.toLowerCase()
    : "auto";

// Ikon upload (https) atau ikon bawaan di public/assets
const cleanLineIcon = (raw) => {
  const v = String(raw || "").trim();
  return /^https:\/\//i.test(v) || /^\/assets\/[\w-]+\.(svg|webp|png)$/.test(v) ? v.slice(0, 500) : "";
};

// Baris kosong di awal ikut terpotong oleh trim, jadi ikonnya digeser supaya tetap sejajar
const cleanDescription = (rawText, rawIcons) => {
  const text = String(rawText || "");
  const skipped = text.match(/^\s*/)[0].split("\n").length - 1;
  const description = text.trim().slice(0, 300).trim();
  const icons = description
    ? description.split("\n").map((_, k) => cleanLineIcon(rawIcons?.[k + skipped]))
    : [];
  return { description, descriptionIcons: icons.some(Boolean) ? icons : [] };
};

const cleanLinks = (links) =>
  (Array.isArray(links) ? links : [])
    .slice(0, MAX_LINKS)
    .map((l) => {
      const type = LINK_TYPES.includes(l?.type) ? l.type : "link";
      return {
        label: String(l?.label || "").trim().slice(0, 60),
        type,
        url:
          type === "link"
            ? cleanUrl(l?.url)
            : type === "panel"
              ? cleanDonateUrls(l?.url)
              : type === "wa"
                ? String(l?.url || "").trim().slice(0, 200)
                : "",
        subtext: String(l?.subtext || "").trim().slice(0, 120),
        ...cleanDescription(type === "panel" ? l?.description : "", l?.descriptionIcons),
        iconUrl: /^https:\/\//i.test(String(l?.iconUrl || "").trim()) ? cleanUrl(l.iconUrl) : "",
        accentColor: cleanLinkColor(l?.accentColor),
        subtextColor: cleanLinkColor(l?.subtextColor),
        isVisible: l?.isVisible !== false,
        isDisabled: l?.isDisabled === true,
      };
    })
    .filter((l) => l.label && (l.isDisabled || !["link", "panel"].includes(l.type) || l.url));

const cleanRisingTiers = (items, currentItems = []) =>
  (Array.isArray(items) ? items : [])
    .slice(0, MAX_RISING)
    .map((t) => {
      const name = String(t?.name || "").trim().slice(0, 40);
      const price = Math.round(Number(t?.price));
      const workerPrice = Math.round(Number(
        t?.workerPrice ?? currentItems.find((item) => item.name === name)?.workerPrice,
      ));
      const tier = t?.tier ?? currentItems.find((item) => item.name === name)?.tier;
      return {
        name,
        price: Number.isFinite(price) && price > 0 ? price : 0,
        workerPrice: Number.isFinite(workerPrice) && workerPrice > 0 ? workerPrice : 0,
        icon: RISING_ICONS.includes(t?.icon) ? t.icon : "merah",
        tier: PACKAGE_TIERS.includes(tier) ? tier : "",
        isVisible: t?.isVisible !== false,
      };
    })
    .filter((t) => t.name);

// WhatsApp boleh tanpa url (otomatis pakai nomor WA order)
const cleanSocialIcons = (items) =>
  (Array.isArray(items) ? items : [])
    .slice(0, MAX_SOCIALS)
    .map((s) => ({
      platform: String(s?.platform || "").toLowerCase(),
      url: cleanUrl(s?.url),
      followerCount:
        Number.isSafeInteger(s?.followerCount) && s.followerCount >= 0
          ? s.followerCount
          : undefined,
    }))
    .filter(
      (s) =>
        SOCIAL_PLATFORMS.includes(s.platform) &&
        (s.url || s.platform === "whatsapp"),
    );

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
  if (body.profileName !== undefined) {
    const name = String(body.profileName).trim();
    if (!name) throw fail("Nama profil wajib diisi.", 400);
    doc.profileName = name;
  }
  if (body.profileBio !== undefined) doc.profileBio = String(body.profileBio);
  if (body.linkUpdate !== undefined) {
    const { index, previous, link } = body.linkUpdate || {};
    const [clean] = cleanLinks([link]);
    if (!clean) throw fail("Isi teks tombol dan URL yang valid untuk link aktif.", 400);
    if (index === null) {
      if (doc.links.length >= MAX_LINKS) throw fail("Maksimal 20 tombol.", 400);
      doc.links.push(clean);
    } else {
      if (!Number.isInteger(index) || index < 0 || index >= doc.links.length ||
          !previous || JSON.stringify(cleanLinks([doc.links[index]])) !== JSON.stringify(cleanLinks([previous])))
        throw fail("Link telah berubah. Muat ulang halaman sebelum menyimpan.", 409);
      doc.links[index] = clean;
    }
  } else if (body.links !== undefined) doc.links = cleanLinks(body.links);
  if (body.socialIcons !== undefined)
    doc.socialIcons = cleanSocialIcons(body.socialIcons);
  if (body.risingTiers !== undefined)
    doc.risingTiers = cleanRisingTiers(body.risingTiers, doc.risingTiers);
  if (body.classicTiers !== undefined)
    doc.classicTiers = cleanRisingTiers(body.classicTiers, doc.classicTiers);
  if (body.montageTiers !== undefined)
    doc.montageTiers = cleanRisingTiers(body.montageTiers, doc.montageTiers);
  if (body.mabarTiers !== undefined)
    doc.mabarTiers = cleanRisingTiers(body.mabarTiers, doc.mabarTiers);
  // Hanya kategori yang dikirim yang berubah
  TERM_KEYS.forEach((k) => {
    if (typeof body.terms?.[k] === "string") doc.set(`terms.${k}`, body.terms[k]);
  });
  doc.updatedBy = userId;
  await doc.save();

  const after = doc.toJSON();
  const changes = {
    announcementText: { from: before.announcementText, to: doc.announcementText },
    waNumber: { from: before.waNumber, to: doc.waNumber },
    spenderTitle: { from: before.spenderTitle, to: doc.spenderTitle },
  };
  ["profileName", "profileBio", "links", "socialIcons", "risingTiers", "classicTiers", "montageTiers", "mabarTiers"].forEach((k) => {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) {
      changes[k] = { from: before[k], to: after[k] };
    }
  });

  TERM_KEYS.forEach((k) => {
    const from = before.terms?.[k] || "";
    const to = after.terms?.[k] || "";
    if (from !== to) changes[`terms_${k}`] = { from, to };
  });

  await logAction({
    action: "UPDATE",
    entityType: "SiteSetting",
    entityId: doc._id,
    changes,
    performedBy: userId,
  });
  return doc;
};

const destroyAvatar = async (url) => {
  if (!url) return;
  const filename = url.split("/").pop().split(".")[0];
  await cloudinary.uploader.destroy(`jokicalm/site/${filename}`).catch(() => {});
};

const setAvatar = async (file, userId) => {
  if (!file) throw fail("File gambar wajib diupload.", 400);
  const doc = await getSettings();

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "jokicalm/site",
        transformation: [{ width: 400, height: 400, crop: "fill", gravity: "face" }],
      },
      (error, r) => (error ? reject(error) : resolve(r)),
    );
    stream.end(file.buffer);
  });

  await destroyAvatar(doc.avatar);
  doc.avatar = result.secure_url;
  doc.updatedBy = userId;
  await doc.save();

  await logAction({
    action: "UPDATE",
    entityType: "SiteSetting",
    entityId: doc._id,
    changes: { avatar: { from: null, to: "(diganti)" } },
    performedBy: userId,
  });
  return doc;
};

const uploadLinkIcon = async (file) => {
  if (!file) throw fail("File ikon wajib diupload.", 400);

  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: "jokicalm/site/link-icons", resource_type: "image" },
      (error, image) => (error ? reject(error) : resolve(image)),
    );
    stream.end(file.buffer);
  });

  return result.secure_url;
};

module.exports = { getSettings, updateSettings, setAvatar, uploadLinkIcon };

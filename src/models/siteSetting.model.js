const mongoose = require("mongoose");
const baseSchemaOptions = require("../config/schemaOptions");

const LINK_TYPES = ["link", "pricelist", "wa", "panel"];
const linkColorField = {
  type: String,
  default: "auto",
  validate: (value) => /^(auto|yellow|cyan|pink|green|#[\da-f]{6})$/i.test(value),
};
const SOCIAL_PLATFORMS = [
  "instagram",
  "tiktok",
  "youtube",
  "whatsapp",
  "telegram",
  "facebook",
];

// Satu tombol di halaman link (mirip Linktree).
// type "link"      : url = alamat tujuan
// type "pricelist" : otomatis ke halaman list harga season aktif (url diabaikan)
// type "wa"        : url = isi pesan WhatsApp, nomor diambil dari waNumber
// type "panel"     : diklik terbuka di tempat, berisi description + tombol donate; url = satu alamat per baris
const linkSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 60 },
    type: { type: String, enum: LINK_TYPES, default: "link" },
    url: { type: String, trim: true, maxlength: 500, default: "" },
    subtext: { type: String, trim: true, maxlength: 120, default: "" },
    description: { type: String, trim: true, maxlength: 300, default: "" },
    // Ikon per baris description (urutan sama dengan barisnya), "" = tanpa ikon
    descriptionIcons: { type: [{ type: String, trim: true, maxlength: 500 }], default: [] },
    iconUrl: { type: String, trim: true, maxlength: 500, default: "" },
    accentColor: { ...linkColorField },
    subtextColor: { ...linkColorField },
    isVisible: { type: Boolean, default: true },
    isDisabled: { type: Boolean, default: false },
  },
  { _id: false },
);

// Satu kartu di halaman Joki Rising (sub menu list harga).
// icon: kunci gambar piala di frontend (public/assets/rising/<icon>.webp)
// price 0 = tampil "Belum tersedia"
const RISING_ICONS = ["merah", "emas", "ungu", "biru", "hijau", "coklat"];
// tier: diisi kalau paketnya memakai acuan rank (tampil seperti kartu Rank); kosong = paket biasa
const PACKAGE_TIERS = ["GM", "EPIC", "LEGEND", "MAWI", "HONOR", "GLORY", "IMO"];
const risingTierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    price: { type: Number, default: 0, min: 0 },
    workerPrice: { type: Number, default: 0, min: 0 },
    icon: { type: String, enum: RISING_ICONS, default: "merah" },
    tier: { type: String, enum: ["", ...PACKAGE_TIERS], default: "" },
    isVisible: { type: Boolean, default: true },
  },
  { _id: false },
);

// Teks S&K di bawah kartu harga, satu per kategori pricelist
const termsField = { type: String, trim: true, maxlength: [1000, "S&K maksimal 1000 karakter."], default: "" };

// Ikon sosmed kecil di bawah bio.
const socialIconSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: SOCIAL_PLATFORMS, required: true },
    url: { type: String, trim: true, maxlength: 500, default: "" },
    followerCount: { type: Number, min: 0, validate: Number.isSafeInteger },
  },
  { _id: false },
);

// Satu dokumen saja (singleton): teks & pengaturan halaman publik yang bisa
// diedit owner dari dashboard tanpa ubah kode.
const siteSettingSchema = new mongoose.Schema(
  {
    announcementText: {
      type: String,
      trim: true,
      maxlength: [500, "Teks pengumuman maksimal 500 karakter."],
      default:
        "Harga yang tertera di poster toko adalah harga awal. Promo akhir season order 10+2 berlaku kelipaatan.",
    },
    waNumber: {
      type: String,
      trim: true,
      default: "62895385134865",
    },
    spenderTitle: {
      type: String,
      trim: true,
      maxlength: [60, "Judul maksimal 60 karakter."],
      default: "TOP SPENDER",
    },
    // Harga donate VIP per 1 match (Rp), diatur dari halaman VIP
    vipMatchPrice: { type: Number, min: 1, default: 5000 },
    // â”€â”€ Halaman link (jokicalm.store) â”€â”€
    profileName: {
      type: String,
      trim: true,
      maxlength: [40, "Nama profil maksimal 40 karakter."],
      default: "JOKICALM",
    },
    profileBio: {
      type: String,
      trim: true,
      maxlength: [300, "Bio maksimal 300 karakter."],
      default: "",
    },
    avatar: { type: String, default: null },
    socialIcons: { type: [socialIconSchema], default: [] },
    links: {
      type: [linkSchema],
      default: () => [
        { label: "LIST HARGA", type: "pricelist", url: "", subtext: "", isVisible: true },
        {
          label: "JOKI RISING STAR",
          type: "wa",
          url: "mau joko rising star dong",
          subtext: "",
          isVisible: true,
        },
        {
          label: "JOKI GENDONG",
          type: "wa",
          url: "mau jokgen dong",
          subtext: "",
          isVisible: true,
        },
      ],
    },
    // ── Halaman Joki Rising (sub menu list harga) ──
    risingTiers: {
      type: [risingTierSchema],
      default: () => [
        { name: "REGIONAL", price: 0, icon: "merah", isVisible: true },
        { name: "SUBREGIONAL", price: 0, icon: "emas", isVisible: true },
        { name: "PROVINSI", price: 0, icon: "ungu", isVisible: true },
        { name: "KOTA", price: 0, icon: "biru", isVisible: true },
        { name: "HIJAU", price: 0, icon: "hijau", isVisible: true },
        { name: "COKLAT", price: 0, icon: "coklat", isVisible: true },
      ],
    },
    classicTiers: { type: [risingTierSchema], default: [] },
    montageTiers: { type: [risingTierSchema], default: [] },
    mabarTiers: { type: [risingTierSchema], default: [] },
    terms: {
      rank: { ...termsField },
      gendong: { ...termsField },
      mabar: { ...termsField },
      classic: { ...termsField },
      rising: { ...termsField },
      montage: { ...termsField },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  baseSchemaOptions,
);

module.exports = mongoose.model("SiteSetting", siteSettingSchema);

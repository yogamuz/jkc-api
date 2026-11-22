const mongoose = require("mongoose");
const baseSchemaOptions = require("../config/schemaOptions");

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
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  baseSchemaOptions,
);

module.exports = mongoose.model("SiteSetting", siteSettingSchema);
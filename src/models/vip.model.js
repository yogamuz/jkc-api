const mongoose = require("mongoose");
const baseSchemaOptions = require("../config/schemaOptions");

// Member VIP: orang yang donate ke owner. Jumlah match dihitung di frontend dari
// `donate` / SiteSetting.vipMatchPrice (tidak disimpan), jadi harga per match bisa diubah.
const vipSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Nama wajib diisi."],
      trim: true,
      maxlength: [40, "Nama maksimal 40 karakter."],
    },
    // ID game Mobile Legends, mis. "123456789 (1234)"
    mlId: {
      type: String,
      required: [true, "ID ML wajib diisi."],
      trim: true,
      maxlength: [30, "ID ML maksimal 30 karakter."],
    },
    // Nominal donate dalam rupiah
    donate: {
      type: Number,
      required: [true, "Donate wajib diisi."],
      min: [0, "Donate tidak boleh minus."],
    },
    note: { type: String, trim: true, maxlength: [200, "Note maksimal 200 karakter."], default: "" },
    // Status pengerjaan match VIP (sama seperti status order di Data)
    status: { type: String, enum: ["PENDING", "PROCESS", "DONE"], default: "PENDING" },
    // Tanggal & jam VIP dicatat (diisi di modal tambah, default saat dibuat)
    date: { type: Date, default: Date.now },
    // Jumlah match yang sudah dimainkan; sisa = total match - matchPlayed
    matchPlayed: { type: Number, min: [0, "Match tidak boleh minus."], default: 0 },
    // Jumlah match manual (mis. promo). null = otomatis dari donate / harga per match.
    matchTotal: { type: Number, min: [0, "Match tidak boleh minus."], default: null },
  },
  baseSchemaOptions,
);

module.exports = mongoose.model("Vip", vipSchema);

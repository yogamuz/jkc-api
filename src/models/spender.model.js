const mongoose = require("mongoose");
const baseSchemaOptions = require("../config/schemaOptions");

// Profil customer untuk papan "Top Spender".
// Nama customer di order itu teks bebas, jadi satu orang bisa punya beberapa
// penulisan nama -> disimpan di `aliases`, total belanjanya digabung.
const spenderSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Nama spender wajib diisi."],
      trim: true,
      maxlength: [40, "Nama maksimal 40 karakter."],
    },
    // Nama yang tampil di halaman publik (opsional). `name` tetap dipakai
    // sebagai nama di order (kunci pencocokan) dan hanya terlihat di dashboard.
    displayName: { type: String, trim: true, maxlength: 40, default: "" },
    aliases: { type: [String], default: [] },
    avatar: { type: String, default: null },
    // Sosmed fleksibel: owner bisa tambah platform baru tanpa ubah kode
    socials: {
      type: [
        new mongoose.Schema(
          {
            platform: { type: String, required: true, trim: true, maxlength: 30 },
            url: { type: String, required: true, trim: true, maxlength: 300 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    isVisible: { type: Boolean, default: true },
    showAmount: { type: Boolean, default: false },
  },
  baseSchemaOptions,
);

module.exports = mongoose.model("Spender", spenderSchema);
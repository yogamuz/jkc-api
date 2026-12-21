const mongoose = require("mongoose");

// Jumlah klik tombol halaman link (jokicalm.store), satu dokumen per tombol per hari.
// day pakai tanggal WIB (format YYYY-MM-DD). Tombol dikenali dari label-nya.
const linkClickSchema = new mongoose.Schema(
  {
    day: { type: String, required: true },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    clicks: { type: Number, default: 0 },
  },
  { timestamps: true },
);

linkClickSchema.index({ day: 1, label: 1 }, { unique: true });

module.exports = mongoose.model("LinkClick", linkClickSchema);

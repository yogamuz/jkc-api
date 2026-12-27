const mongoose = require("mongoose");
const baseSchemaOptions = require("../config/schemaOptions");

const bubbleSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    side: { type: String, enum: ["in", "out", "mono"], required: true }, // mono = monolog, di luar chat
    time: { type: String, required: true },
    text: { type: String, default: "" },
    replyTo: { type: String, default: "" },
    replyPart: { type: Number, default: 0 }, // yang dikutip bubble ke berapa dari chat itu (0 = pertama)
    deletedAt: { type: Number }, // terisi = ada di riwayat hapus
  },
  { _id: false, id: false },
);

// Satu script per akun: _id = id user, jadi tidak mungkin ada dua dokumen untuk akun yang sama.
const scriptKontenSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    contact: { type: String, default: "" },
    bubbles: { type: [bubbleSchema], default: [] },
    usedContacts: { type: [String], default: [] }, // nama kontak yang PDF-nya pernah didownload, terbaru dulu
    // Naik tiap simpan; dipakai menolak simpanan dari perangkat yang datanya sudah basi
    version: { type: Number, required: true },
  },
  baseSchemaOptions,
);

module.exports = mongoose.model("ScriptKonten", scriptKontenSchema);

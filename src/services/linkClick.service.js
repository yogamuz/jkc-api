const LinkClick = require("../models/linkClick.model");

// Tanggal hari ini (atau date) menurut WIB, format YYYY-MM-DD
const wibDay = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);

// Tambah 1 klik untuk tombol ini di hari ini (dibuat otomatis kalau belum ada)
const recordClick = (label) =>
  LinkClick.updateOne(
    { day: wibDay(), label },
    { $inc: { clicks: 1 } },
    { upsert: true },
  );

// Data harian `days` hari terakhir (termasuk hari ini), urut dari yang lama
const getDailyClicks = async (days) => {
  const from = wibDay(new Date(Date.now() - (days - 1) * 24 * 60 * 60 * 1000));
  const rows = await LinkClick.find({ day: { $gte: from } })
    .select("day label clicks -_id")
    .sort({ day: 1 })
    .lean();
  return { from, to: wibDay(), rows };
};

// Hapus semua data klik (dipakai tombol RESET owner). Mengembalikan jumlah dokumen yang dihapus.
const resetClicks = async () => (await LinkClick.deleteMany({})).deletedCount;

module.exports = { recordClick, getDailyClicks, resetClicks };

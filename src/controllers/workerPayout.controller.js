const WorkerRegistry = require("../models/workerRegistry.model");

const transferMethods = new Set(["SeaBank", "BCA", "ShopeePay", "DANA"]);
const qrisImageTypes = new Map([
  ["png", "image/png"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["webp", "image/webp"],
]);

const resolvePayoutWorker = (req, res, next) => {
  if (req.params.name !== undefined && req.user.role === "owner") {
    req.payoutWorker = { name: req.params.name.trim().replace(/\s+/g, " ").toUpperCase() };
    return next();
  }
  if (req.params.name === undefined && req.user.workerAccess && req.user.workerId) {
    req.payoutWorker = { _id: req.user.workerId, isActive: true };
    return next();
  }
  return res.status(403).json({ message: "Akses metode pembayaran ditolak." });
};

const getPayout = async (req, res) => {
  const worker = await WorkerRegistry.findOne(req.payoutWorker).select("+payoutMethod");
  if (!worker) return res.status(404).json({ message: "Worker aktif harus terhubung ke Worker Registry untuk mengatur pembayaran." });
  return res.set("Cache-Control", "no-store").json({ payment: worker.payoutMethod ?? null });
};

const getImageType = (image) => {
  if (image.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return "image/png";
  if (image.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"))) return "image/jpeg";
  if (image.toString("ascii", 0, 4) === "RIFF" && image.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
};

const updatePayout = async (req, res) => {
  const { method, accountNumber, accountName } = req.body ?? {};
  const payoutMethod = { method };
  const filter = { ...req.payoutWorker };
  const update = { $set: { payoutMethod } };

  if (method === "QRIS") {
    if (req.file) {
      const extension = /\.([^.]+)$/.exec(req.file.originalname)?.[1].toLowerCase();
      const declaredType = req.file.mimetype === "image/jpg" ? "image/jpeg" : req.file.mimetype;
      const contentType = getImageType(req.file.buffer);
      if (!contentType || contentType !== declaredType || contentType !== qrisImageTypes.get(extension)) {
        return res.status(400).json({ message: "Gunakan gambar QRIS PNG, JPG, JPEG, atau WebP yang valid." });
      }
      update.$set.payoutQris = { contentType, image: req.file.buffer };
    } else {
      filter["payoutMethod.method"] = "QRIS";
      filter["payoutQris.image"] = { $exists: true };
    }
  } else {
    if (!transferMethods.has(method)) return res.status(400).json({ message: "Pilih metode pembayaran yang tersedia." });
    if (typeof accountNumber !== "string" || !/^\d{5,32}$/.test(accountNumber.trim()) ||
        typeof accountName !== "string" || !accountName.trim() || accountName.trim().length > 100) {
      return res.status(400).json({ message: "Isi nomor rekening atau HP (5–32 digit) dan nama pemilik (maksimal 100 karakter)." });
    }
    payoutMethod.accountNumber = accountNumber.trim();
    payoutMethod.accountName = accountName.trim();
    update.$unset = { payoutQris: 1 };
  }

  const worker = await WorkerRegistry.findOneAndUpdate(filter, update, { returnDocument: "after", runValidators: true })
    .select("+payoutMethod");
  if (!worker) {
    if (method === "QRIS" && !req.file && await WorkerRegistry.exists(req.payoutWorker)) {
      return res.status(400).json({ message: "Unggah gambar QRIS terlebih dahulu." });
    }
    return res.status(404).json({ message: "Worker tidak ditemukan di Worker Registry." });
  }
  return res.set("Cache-Control", "no-store").json({ payment: worker.payoutMethod });
};

const getQris = async (req, res) => {
  const worker = await WorkerRegistry.findOne({ ...req.payoutWorker, "payoutMethod.method": "QRIS" })
    .select("+payoutQris");
  if (!worker?.payoutQris?.image) return res.status(404).json({ message: "Gambar QRIS belum tersedia." });
  return res.set("Cache-Control", "no-store").type(worker.payoutQris.contentType).send(Buffer.from(worker.payoutQris.image));
};

const deletePayout = async (req, res) => {
  const result = await WorkerRegistry.updateOne(req.payoutWorker, { $unset: { payoutMethod: 1, payoutQris: 1 } });
  if (!result.matchedCount) return res.status(404).json({ message: "Worker tidak ditemukan di Worker Registry." });
  return res.set("Cache-Control", "no-store").status(204).end();
};

module.exports = { resolvePayoutWorker, getPayout, updatePayout, getQris, deletePayout };

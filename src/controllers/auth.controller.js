const mongoose = require("mongoose");
const WorkerRegistry = require("../models/workerRegistry.model");
const User = require("../models/user.model");
const { generateTokenAndSetCookie, clearAuthCookie } = require("../utils/jwt.utils");
const cloudinary = require("../config/cloudinary");

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_BYTES = 72;

const getPasswordValidationMessage = (password, label = "Password") => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return `${label} minimal ${MIN_PASSWORD_LENGTH} karakter.`;
  }
  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return `${label} maksimal ${MAX_PASSWORD_BYTES} byte UTF-8.`;
  }
  return null;
};

const register = async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === "production" || process.env.DISABLE_REGISTER !== "false") {
      return res.status(403).json({ message: "Registrasi sudah dinonaktifkan." });
    }
    const { username, password } = req.body;
    if (typeof username !== "string" || !username || !password) {
      return res.status(400).json({ message: "Username dan password wajib diisi." });
    }
    const passwordError = getPasswordValidationMessage(password);
    if (passwordError) return res.status(400).json({ message: passwordError });
    const exists = await User.findOne({ username: username.toLowerCase() });
    if (exists) return res.status(400).json({ message: "Username sudah digunakan." });
    const user = await User.create({ username, password, role: "owner" });
    const payload = { id: user._id, username: user.username, role: user.role, sessionVersion: user.sessionVersion ?? 0 };
    generateTokenAndSetCookie(res, payload);
    res.status(201).json({
      message: "Akun berhasil dibuat.",
      user: { id: user._id, username: user.username, role: user.role, avatar: user.avatar },
    });
  } catch (err) {
    next(err);
  }
};

const login = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (typeof username !== "string" || !username || typeof password !== "string" || !password) {
      return res.status(400).json({ message: "Username dan password wajib diisi." });
    }
    const user = await User.findOne({ username: username.toLowerCase() }).select("+password +sessionVersion");
    if (!user) return res.status(401).json({ message: "Username atau password salah." });
    const isMatch = await user.comparePassword(password);
    if (!isMatch) return res.status(401).json({ message: "Username atau password salah." });
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });
    const payload = { id: user._id, username: user.username, role: user.role, sessionVersion: user.sessionVersion ?? 0 };
    generateTokenAndSetCookie(res, payload);
    res.json({
      message: "Login berhasil.",
      user: { id: user._id, username: user.username, role: user.role, avatar: user.avatar, lastLogin: user.lastLogin, workerId: user.workerId, workerAccess: user.workerAccess, navOrder: user.navOrder ?? null },
    });
  } catch (err) {
    next(err);
  }
};

const logout = async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.user.id }, { $inc: { sessionVersion: 1 } });
    clearAuthCookie(res);
    res.json({ message: "Logout berhasil." });
  } catch (err) {
    next(err);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User tidak ditemukan." });
    res.json({
      user: { id: user._id, username: user.username, role: user.role, avatar: user.avatar, lastLogin: user.lastLogin, createdAt: user.createdAt, workerId: user.workerId, workerAccess: user.workerAccess, navOrder: user.navOrder ?? null },
    });
  } catch (err) {
    next(err);
  }
};

const NAV_KEY_RE = /^[a-zA-Z]{1,40}$/;

// Simpan urutan menu sidebar milik user yang login; null = kembali ke urutan default
const updateNavOrder = async (req, res, next) => {
  try {
    const { navOrder } = req.body;
    const valid = navOrder === null || (
      Array.isArray(navOrder) && navOrder.length <= 30 &&
      navOrder.every((key) => typeof key === "string" && NAV_KEY_RE.test(key)) &&
      new Set(navOrder).size === navOrder.length
    );
    if (!valid) return res.status(400).json({ message: "Urutan menu tidak valid." });
    const update = navOrder === null ? { $unset: { navOrder: 1 } } : { $set: { navOrder } };
    const user = await User.findByIdAndUpdate(req.user.id, update, { new: true });
    if (!user) return res.status(404).json({ message: "User tidak ditemukan." });
    res.json({ navOrder: user.navOrder ?? null });
  } catch (err) {
    next(err);
  }
};

const changePassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (typeof currentPassword !== "string" || !currentPassword || !newPassword) {
      return res.status(400).json({ message: "Password lama dan baru wajib diisi." });
    }
    const passwordError = getPasswordValidationMessage(newPassword, "Password baru");
    if (passwordError) return res.status(400).json({ message: passwordError });
    const user = await User.findById(req.user.id).select("+password +sessionVersion");
    if (!user) return res.status(401).json({ message: "User tidak ditemukan." });
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) return res.status(401).json({ message: "Password lama salah." });
    user.password = newPassword;
    user.$inc("sessionVersion", 1);
    await user.save();
    clearAuthCookie(res);
    res.json({ message: "Password berhasil diubah. Silakan login ulang." });
  } catch (err) {
    next(err);
  }
};

// ── Avatar Upload ─────────────────────────────────────────
// PATCH /api/auth/avatar
const uploadAvatar = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "File gambar wajib diupload." });
    }

    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ message: "User tidak ditemukan." });

    // Hapus avatar lama
    if (user.avatar) {
      const parts = user.avatar.split("/");
      const filename = parts[parts.length - 1].split(".")[0];
      const publicId = `jokicalm/avatars/${filename}`;
      await cloudinary.uploader.destroy(publicId).catch(() => {});
    }

    // Upload buffer ke cloudinary via stream
    const uploadResult = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: "jokicalm/avatars",
          transformation: [{ width: 200, height: 200, crop: "fill", gravity: "face" }],
        },
        (error, result) => {
          if (error) reject(error);
          else resolve(result);
        }
      );
      stream.end(req.file.buffer);
    });

    user.avatar = uploadResult.secure_url;
    await user.save({ validateBeforeSave: false });

    res.json({ message: "Avatar berhasil diupload.", avatar: user.avatar });
  } catch (err) {
    next(err);
  }
};

// ── User Management (owner only) ─────────────────────────

const getUsers = async (req, res, next) => {
  try {
    const users = await User.find().select("-password");
    res.json({ users });
  } catch (err) {
    next(err);
  }
};

const readAccountAccess = async ({ role = "admin", workerId, workerAccess = false }) => {
  if (!["admin", "worker"].includes(role) || typeof workerAccess !== "boolean") {
    throw Object.assign(new Error("Role akun tidak valid."), { statusCode: 400 });
  }
  if ((role === "worker" || workerAccess) && !workerId) {
    throw Object.assign(new Error("Pilih worker untuk akun ini."), { statusCode: 400 });
  }
  if (workerId && (!mongoose.isValidObjectId(workerId) || !await WorkerRegistry.exists({ _id: workerId, isActive: true }))) {
    throw Object.assign(new Error("Worker aktif tidak ditemukan."), { statusCode: 400 });
  }
  return { role, workerId: workerId || undefined, workerAccess: role === "worker" || workerAccess };
};

const updateUserAccess = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: "ID akun tidak valid." });
    const access = await readAccountAccess(req.body);
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: { $ne: "owner" } },
      access.workerId ? { $set: access } : {
        $set: { role: access.role, workerAccess: access.workerAccess },
        $unset: { workerId: 1 },
      },
      { new: true, runValidators: true },
    );
    if (!user) return res.status(404).json({ message: "Akun tidak ditemukan." });
    res.json({ user });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Worker sudah terhubung ke akun lain." });
    next(err);
  }
};

const createUser = async (req, res, next) => {
  try {
    const { username, password } = req.body;
    if (typeof username !== "string" || !username || !password) {
      return res.status(400).json({ message: "Username dan password wajib diisi." });
    }
    const passwordError = getPasswordValidationMessage(password);
    if (passwordError) return res.status(400).json({ message: passwordError });
    const exists = await User.findOne({ username: username.toLowerCase() });
    if (exists) return res.status(400).json({ message: "Username sudah digunakan." });
    const access = await readAccountAccess(req.body);
    const user = await User.create({ username, password, ...access });
    res.status(201).json({
      message: "Akun berhasil dibuat.",
      user: { id: user._id, username: user.username, role: user.role, avatar: user.avatar, workerId: user.workerId, workerAccess: user.workerAccess },
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: "Username atau worker sudah digunakan." });
    next(err);
  }
};

const resetUserPassword = async (req, res, next) => {
  try {
    const { newPassword } = req.body;
    const passwordError = getPasswordValidationMessage(newPassword, "Password baru");
    if (passwordError) return res.status(400).json({ message: passwordError });
    const user = await User.findById(req.params.id).select("+sessionVersion");
    if (!user) return res.status(404).json({ message: "User tidak ditemukan." });
    if (user.role === "owner") {
      return res.status(403).json({ message: "Password owner tidak bisa diubah dari sini." });
    }
    user.password = newPassword;
    user.$inc("sessionVersion", 1);
    await user.save();
    res.json({ message: "Password berhasil direset." });
  } catch (err) {
    next(err);
  }
};

const revokeUserSessions = async (req, res, next) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({ message: "ID akun tidak valid." });
    }
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, role: { $in: ["admin", "worker"] } },
      { $inc: { sessionVersion: 1 } },
    ).select("_id");
    if (!user) return res.status(404).json({ message: "Akun Admin atau Worker tidak ditemukan." });
    res.json({ message: "Semua sesi akun sudah dicabut." });
  } catch (err) {
    next(err);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User tidak ditemukan." });
    if (user.role === "owner") {
      return res.status(403).json({ message: "Akun owner tidak bisa dihapus." });
    }
    await user.deleteOne();
    res.json({ message: "Akun admin berhasil dihapus." });
  } catch (err) {
    next(err);
  }
};

module.exports = { register, login, logout, getMe, updateNavOrder, changePassword, uploadAvatar, getUsers, createUser, updateUserAccess, resetUserPassword, revokeUserSessions, deleteUser };

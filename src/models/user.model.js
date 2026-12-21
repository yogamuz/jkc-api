const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, "Username wajib diisi"],
      unique: true,
      trim: true,
      lowercase: true,
      minlength: [3, "Username minimal 3 karakter"],
    },
    password: {
      type: String,
      required: [true, "Password wajib diisi"],
      minlength: [6, "Password minimal 6 karakter"],
      select: false,
    },
    role: {
      type: String,
      enum: ["owner", "admin", "worker"],
      default: "admin",
    },
    workerId: { type: mongoose.Schema.Types.ObjectId, ref: "WorkerRegistry", unique: true, sparse: true },
    workerAccess: { type: Boolean, default: false },
    avatar: {
      type: String,
      default: null, // URL cloudinary
    },
    lastLogin: {
      type: Date,
      default: null,
    },
    sessionVersion: { type: Number, default: 0, select: false },
    // Urutan menu sidebar pilihan user (berlaku di semua device); kosong = urutan default
    navOrder: { type: [String], default: undefined },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
  this.passwordChangedAt = new Date();
});
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model("User", userSchema);

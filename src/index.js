const { dashboardSummary } = require("./controllers/order.controller");
const { protect, requireRole } = require("./middlewares/auth.middleware");
const { webhookCallback } = require("grammy");
const { createBot } = require("./bot");

const express = require("express");
const cookieParser = require("cookie-parser");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
require("dotenv").config();

const connectDB = require("./config/db");
const authRoutes = require("./routes/auth.routes");
const seasonRoutes = require("./routes/season.routes");
const orderRoutes = require("./routes/order.routes");
const workerRoutes = require("./routes/worker.routes");
const auditLogRoutes = require("./routes/auditLog.routes");
const { errorHandler } = require("./middlewares/error.middleware");


const app = express();

// ── Connect Database ──────────────────────────────────────
connectDB().catch(() => {}); // gagal di sini dicoba ulang oleh middleware /api di bawah

// ── Global Middleware ─────────────────────────────────────
app.use(helmet());

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.CLIENT_URL_DEV,
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
  })
);

// Script panjang + riwayat hapusnya bisa melewati batas bawaan 100kb
app.use("/api/script-konten", express.json({ limit: "2mb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

const publicReadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { message: "Terlalu banyak permintaan. Coba lagi sebentar." },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(["/api/site/public", "/api/seasons/public/rates"], publicReadLimiter);

// Pastikan DB tersambung (coba ulang kalau koneksi awal gagal; instan kalau sudah connect)
app.use("/api", (req, res, next) => {
  if (req.path === "/health") return next();
  connectDB().then(() => next(), next);
});

// ── Routes ────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/seasons", seasonRoutes);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/dashboard/summary", protect, requireRole("owner", "admin"), dashboardSummary);
app.use("/api/workers", workerRoutes);
app.use("/api/worker-registry", require("./routes/workerRegistry.routes"));
app.use("/api/site", require("./routes/site.routes"));
app.use("/api/spenders", require("./routes/spender.routes"));
app.use("/api/vips", require("./routes/vip.routes"));
app.use("/api/script-konten", require("./routes/scriptKonten.routes"));

// Telegram webhook (dipanggil Telegram saat tombol TAKE/DROP ditekan)
let telegramBot = null;
app.post("/api/telegram/webhook", (req, res, next) => {
  try {
    const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secretToken) {
      return res.status(503).json({ message: "Webhook Telegram belum dikonfigurasi." });
    }
    if (!telegramBot) telegramBot = createBot();
    return webhookCallback(telegramBot, "express", {
      secretToken,
    })(req, res, next);
  } catch (err) {
    next(err);
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// ── Error Handler (harus paling bawah) ───────────────────
app.use(errorHandler);

// ── Start Server ──────────────────────────────────────────
if (process.env.NODE_ENV !== "production") {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT} [${process.env.NODE_ENV}]`);
  });
}

module.exports = app;

const mongoose = require("mongoose");

// Di Vercel (serverless) modul bisa dipanggil ulang di instance yang sama:
// pakai ulang koneksi/promise yang sudah ada, jangan connect berkali-kali.
let connecting = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (connecting) return connecting;
  try {
    connecting = mongoose.connect(process.env.MONGO_URI);
    const conn = await connecting;
    console.log(`✅ MongoDB connected: ${conn.connection.host}`);
    return conn;
  } catch (err) {
    connecting = null;
    console.error(`❌ MongoDB connection error: ${err.message}`);
    // Di production jangan matikan proses: request berikutnya bisa coba connect lagi
    if (process.env.NODE_ENV !== "production") process.exit(1);
    throw err;
  }
};

module.exports = connectDB;

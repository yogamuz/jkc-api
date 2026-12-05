const jwt = require("jsonwebtoken");

const COOKIE_NAME = "joki_token";

const authCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
});

const clearLegacyAuthCookie = (res, options) => {
  if (options.secure) {
    res.cookie(COOKIE_NAME, "", { ...options, domain: ".jokicalm.store", maxAge: 0 });
  }
};

/**
 * Generate JWT token dan set ke HttpOnly cookie
 * @param {object} res - Express response object
 * @param {object} payload - Data yang disimpan di token { id, username, role }
 */
const generateTokenAndSetCookie = (res, payload) => {
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

  const thirtyDays = 30 * 24 * 60 * 60 * 1000;

  const options = authCookieOptions();
  clearLegacyAuthCookie(res, options);
  res.cookie(COOKIE_NAME, token, { ...options, maxAge: thirtyDays });

  return token;
};

/**
 * Verify JWT token
 * @param {string} token
 * @returns {object} decoded payload
 */
const verifyToken = (token) => {
  return jwt.verify(token, process.env.JWT_SECRET);
};

/**
 * Clear auth cookie (untuk logout)
 * @param {object} res
 */
const clearAuthCookie = (res) => {
  const options = authCookieOptions();
  clearLegacyAuthCookie(res, options);
  res.cookie(COOKIE_NAME, "", { ...options, maxAge: 0 });
};

module.exports = {
  generateTokenAndSetCookie,
  verifyToken,
  clearAuthCookie,
  COOKIE_NAME,
};

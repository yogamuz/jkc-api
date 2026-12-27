const scripts = require("../services/scriptKonten.service");

// GET /api/script-konten
const get = async (req, res, next) => {
  try {
    res.json({ data: await scripts.getScript(req.user.id) }); // null = belum pernah disimpan
  } catch (err) {
    next(err);
  }
};

// PUT /api/script-konten  { contact, bubbles, usedContacts?, version }
const save = async (req, res, next) => {
  try {
    const { version } = await scripts.saveScript(req.user.id, req.body);
    res.json({ message: "Script tersimpan.", data: { version } });
  } catch (err) {
    next(err);
  }
};

module.exports = { get, save };

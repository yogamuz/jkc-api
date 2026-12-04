const mongoose = require("mongoose");
const spenders = require("../services/spender.service");

const checkId = (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ message: "ID spender tidak valid." });
    return false;
  }
  return true;
};

// GET /api/spenders
const getAll = async (req, res, next) => {
  try {
    const includeSuggestions = req.query.includeSuggestions === "true";
    const result = await spenders.listSpenders(includeSuggestions);
    res.json(includeSuggestions ? result : { data: result });
  } catch (err) {
    next(err);
  }
};

// GET /api/spenders/suggestions
const suggestions = async (req, res, next) => {
  try {
    res.json({ data: await spenders.suggestNames() });
  } catch (err) {
    next(err);
  }
};

// POST /api/spenders
const create = async (req, res, next) => {
  try {
    const doc = await spenders.createSpender(req.body, req.user.id);
    res.status(201).json({ message: "Spender berhasil ditambahkan.", data: doc });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/spenders/:id
const update = async (req, res, next) => {
  try {
    if (!checkId(req, res)) return;
    const doc = await spenders.updateSpender(req.params.id, req.body, req.user.id);
    res.json({ message: "Spender berhasil diperbarui.", data: doc });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/spenders/:id/avatar  (multipart, field "avatar")
const uploadAvatar = async (req, res, next) => {
  try {
    if (!checkId(req, res)) return;
    const doc = await spenders.setAvatar(req.params.id, req.file, req.user.id);
    res.json({ message: "Avatar berhasil diupload.", data: doc });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/spenders/:id
const remove = async (req, res, next) => {
  try {
    if (!checkId(req, res)) return;
    await spenders.deleteSpender(req.params.id, req.user.id);
    res.json({ message: "Spender berhasil dihapus." });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAll, suggestions, create, update, uploadAvatar, remove };

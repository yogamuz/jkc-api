const mongoose = require("mongoose");
const vips = require("../services/vip.service");

const checkId = (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    res.status(400).json({ message: "ID VIP tidak valid." });
    return false;
  }
  return true;
};

// GET /api/vips
const getAll = async (req, res, next) => {
  try {
    res.json(await vips.listVips()); // { data, matchPrice }
  } catch (err) {
    next(err);
  }
};

// PUT /api/vips/match-price  { matchPrice }
const updateMatchPrice = async (req, res, next) => {
  try {
    const matchPrice = await vips.updateMatchPrice(req.body?.matchPrice, req.user.id);
    res.json({ message: "Harga per match tersimpan.", matchPrice });
  } catch (err) {
    next(err);
  }
};

// POST /api/vips
const create = async (req, res, next) => {
  try {
    const doc = await vips.createVip(req.body, req.user.id);
    res.status(201).json({ message: "VIP berhasil ditambahkan.", data: doc });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/vips/:id
const update = async (req, res, next) => {
  try {
    if (!checkId(req, res)) return;
    const doc = await vips.updateVip(req.params.id, req.body, req.user.id);
    res.json({ message: "VIP berhasil diperbarui.", data: doc });
  } catch (err) {
    next(err);
  }
};

// DELETE /api/vips/:id
const remove = async (req, res, next) => {
  try {
    if (!checkId(req, res)) return;
    await vips.deleteVip(req.params.id, req.user.id);
    res.json({ message: "VIP berhasil dihapus." });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAll, updateMatchPrice, create, update, remove };

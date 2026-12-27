const ScriptKonten = require("../models/scriptKonten.model");

const fail = (message, statusCode) => {
  const e = new Error(message);
  e.statusCode = statusCode;
  return e;
};

const isText = (value, max) => typeof value === "string" && value.length <= max;

const clean = (body) => {
  const { contact, bubbles, usedContacts, version } = body || {};
  if (!isText(contact, 100)) throw fail("Nama kontak maksimal 100 karakter.", 400);
  if (!Number.isSafeInteger(version) || version < 0) throw fail("Versi script tidak valid.", 400);
  if (!Array.isArray(bubbles) || !bubbles.length || bubbles.length > 5000)
    throw fail("Jumlah chat harus 1 sampai 5000, termasuk riwayat hapus.", 400);
  if (usedContacts !== undefined && !(Array.isArray(usedContacts) && usedContacts.length <= 5000 && usedContacts.every((name) => isText(name, 100) && name.trim())))
    throw fail("Riwayat kontak tidak valid.", 400);
  return {
    contact,
    version,
    ...(usedContacts && { usedContacts }), // tidak dikirim (frontend lama) = riwayat di database dibiarkan
    bubbles: bubbles.map((b, i) => {
      const valid =
        isText(b?.id, 64) && b.id &&
        ["in", "out", "mono"].includes(b.side) &&
        isText(b.time, 5) && /^\d{2}:\d{2}$/.test(b.time) &&
        isText(b.text, 5000) &&
        isText(b.replyTo, 64) &&
        (b.replyPart === undefined || (Number.isSafeInteger(b.replyPart) && b.replyPart >= 0)) && // script lama belum punya
        (b.deletedAt === undefined || Number.isSafeInteger(b.deletedAt));
      if (!valid) throw fail(`Chat ke-${i + 1} tidak valid.`, 400);
      const { id, side, time, text, replyTo, replyPart = 0, deletedAt } = b;
      return { id, side, time, text, replyTo, replyPart, ...(deletedAt !== undefined && { deletedAt }) };
    }),
  };
};

const toData = (doc) => doc && { contact: doc.contact, bubbles: doc.bubbles, usedContacts: doc.usedContacts || [], version: doc.version };

const getScript = async (userId) => toData(await ScriptKonten.findById(userId).lean());

// `version` = versi terakhir yang dilihat perangkat ini (0 = belum pernah ada di database).
const saveScript = async (userId, body) => {
  const { version, ...content } = clean(body);
  const conflict = () => fail("Script ini sudah diubah di perangkat lain.", 409);
  if (version === 0) {
    try {
      return toData(await ScriptKonten.create({ _id: userId, ...content, version: 1 }));
    } catch (err) {
      if (err.code === 11000) throw conflict();
      throw err;
    }
  }
  const doc = await ScriptKonten.findOneAndUpdate(
    { _id: userId, version },
    { $set: content, $inc: { version: 1 } },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!doc) throw conflict();
  return toData(doc);
};

module.exports = { getScript, saveScript };

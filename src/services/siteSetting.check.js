// Jalankan: node src/services/siteSetting.check.js (tanpa database)
const assert = require("node:assert");
const SiteSetting = require("../models/siteSetting.model");
const AuditLog = require("../models/auditlog.model");
const { updateSettings } = require("./siteSetting.service");

const doc = new SiteSetting({});
doc.save = () => doc.validate();
SiteSetting.findOne = async () => doc;
AuditLog.create = async () => ({});

const live = "/assets/icon-live.svg";
const upload = "https://res.cloudinary.com/demo/image/upload/a.png";
const panel = (description, descriptionIcons) => ({
  label: "MABAR VIP", type: "panel", url: "https://saweria.co/x", description, descriptionIcons,
});
const save = async (link) => {
  await updateSettings({ links: [link] }, null);
  return doc.toJSON().links[0];
};

(async () => {
  let l = await save(panel("1 Game: 10K\nLive: 20:00 - 04:00", [upload, live]));
  assert.deepEqual([...l.descriptionIcons], [upload, live]);

  // Baris kosong di awal/akhir dibuang tanpa menggeser ikon
  l = await save(panel("\n\nA: 1K\n\nB: 2K\n", ["", "", upload, "", live, live]));
  assert.equal(l.description, "A: 1K\n\nB: 2K");
  assert.deepEqual([...l.descriptionIcons], [upload, "", live]);

  l = await save(panel("A\nB\nC", ["javascript:alert(1)", "/assets/../x.svg", "data:image/svg+xml,x"]));
  assert.deepEqual([...l.descriptionIcons], []);

  // Data lama tanpa ikon tetap bisa diedit lewat linkUpdate
  const old = await save(panel("A: 1K"));
  await updateSettings({ linkUpdate: { index: 0, previous: old, link: panel("A: 1K", [live]) } }, null);
  assert.deepEqual([...doc.toJSON().links[0].descriptionIcons], [live]);

  // Data tersimpan yang punya ikon tidak dianggap berubah (409)
  const previous = JSON.parse(JSON.stringify(doc)).links[0];
  await updateSettings({ linkUpdate: { index: 0, previous, link: panel("A: 2K", [live]) } }, null);
  assert.equal(doc.links[0].description, "A: 2K");
  console.log("siteSetting.check OK");
})().catch((err) => { console.error(err); process.exit(1); });

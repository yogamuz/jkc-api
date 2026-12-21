// Cache singkat di memori untuk endpoint publik (mengurangi query DB per pengunjung).
// Yang disimpan promise-nya, jadi request bersamaan cukup satu query.
// Gagal tidak di-cache. Di Vercel tiap instance punya cache sendiri.
// maxEntries membatasi memori kalau key berasal dari input pengunjung.
const createTtlCache = (ttlMs, maxEntries = 50) => {
  const entries = new Map();
  return (key, load) => {
    const hit = entries.get(key);
    if (hit && hit.expiresAt > Date.now()) return hit.promise;
    if (entries.size >= maxEntries) entries.clear();
    const promise = Promise.resolve().then(load);
    entries.set(key, { promise, expiresAt: Date.now() + ttlMs });
    promise.catch(() => entries.delete(key));
    return promise;
  };
};

module.exports = { createTtlCache };

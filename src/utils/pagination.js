const PAGE_SIZE = 25;

const readPage = (value) => {
  const page = typeof value === "string" ? Number(value) : NaN;
  if (Number.isSafeInteger(page) && page >= 1) return page;
  const error = new Error("Halaman tidak valid.");
  error.statusCode = 400;
  throw error;
};

const getPageInfo = (requestedPage, total, pageSize = PAGE_SIZE) => {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  return { page, totalPages, offset: (page - 1) * pageSize };
};

module.exports = { PAGE_SIZE, readPage, getPageInfo };

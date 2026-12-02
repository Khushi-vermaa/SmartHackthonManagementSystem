// Small helpers shared by every module: a typed error, an async wrapper and the response envelope.
export class HttpError extends Error {
  constructor(status, message, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const ok = (data, meta) => ({ success: true, data, ...(meta ? { meta } : {}) });
export const parseId = (v, label = 'id') => {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Invalid ${label}`, 'BAD_ID');
  return n;
};
export const pageParams = (q) => {
  const page = Math.max(1, parseInt(q.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(q.pageSize) || 10));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
};

import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}
export const badRequest = (m, d) => new HttpError(400, m, d);
export const forbidden = (m = "You don't have permission to do that.") => new HttpError(403, m);
export const notFound = (m = 'Not found.') => new HttpError(404, m);
export const conflict = (m) => new HttpError(409, m);

/** Wrap an async route handler so rejections reach the error middleware. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Parse `value` with a zod schema, throwing a 400 with field errors on failure. */
export function parse(schema, value) {
  const r = schema.safeParse(value);
  if (!r.success) throw badRequest('Some fields are invalid.', r.error.flatten().fieldErrors);
  return r.data;
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) return res.status(400).json({ error: 'Some fields are invalid.', details: err.flatten().fieldErrors });
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
  // Postgres constraint errors → friendly 4xx
  if (err?.code === '23505') return res.status(409).json({ error: 'That record already exists.', details: err.detail });
  if (err?.code === '23503') return res.status(400).json({ error: 'A referenced record does not exist.', details: err.detail });
  if (err?.code === '23514' || err?.code === '22P02') return res.status(400).json({ error: 'A value is not allowed.', details: err.detail ?? err.message });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body is too large.' });
  console.error(`[api] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
}

import { randomBytes } from 'node:crypto';
import { z } from 'zod';

/** Short, URL-safe id with a type prefix, e.g. `s-k3j9x2a1q`. Same shape the frontend generates. */
export const newId = (prefix) => `${prefix}-${randomBytes(6).toString('base64url').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8)}${Date.now().toString(36).slice(-3)}`;

/** Client-proposed ids are accepted (so optimistic UI and server agree) only if they look like ours. */
export const idSchema = z.string().regex(/^[a-z]{1,4}-[a-z0-9-]{2,60}$/i, 'Invalid id');
export const optionalId = (prefix) => idSchema.optional().transform((v) => v ?? newId(prefix));

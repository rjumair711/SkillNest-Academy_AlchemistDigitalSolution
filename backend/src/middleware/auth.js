/**
 * Authentication: every request carries the Supabase access token (JWT) as `Authorization: Bearer …`.
 * The token is verified with Supabase Auth, then mapped to the app profile that holds the role.
 */
import { admin } from '../supabase.js';
import { one } from '../db.js';
import { HttpError, forbidden } from '../lib/http.js';

const cache = new Map(); // token -> { user, exp }
const TTL = 60_000;

async function resolve(token) {
  const hit = cache.get(token);
  if (hit && hit.exp > Date.now()) return hit.user;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, 'Your session has expired. Please sign in again.');
  const profile = await one(
    `select p.id, p.role, p.name, p.email, p.title, p.auth_id, s.status as student_status
       from profiles p left join students s on s.profile_id = p.id
      where p.auth_id = $1`, [data.user.id]);
  if (!profile) throw new HttpError(403, 'This sign-in is not linked to a SkillNest account. Contact the academy office.');
  const user = { id: profile.id, role: profile.role, name: profile.name, email: profile.email, title: profile.title, authId: profile.auth_id, studentStatus: profile.student_status };
  if (cache.size > 5000) cache.clear();
  cache.set(token, { user, exp: Date.now() + TTL });
  return user;
}

/** Forget cached sessions for a profile (after a role, status or email change). */
export function invalidateUser(profileId) {
  for (const [k, v] of cache) if (v.user.id === profileId) cache.delete(k);
}

export async function requireAuth(req, _res, next) {
  try {
    const header = req.get('authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new HttpError(401, 'Sign in to continue.');
    const user = await resolve(token);
    if (user.role === 'student' && user.studentStatus === 'inactive') throw new HttpError(403, 'This account has been deactivated. Please contact the academy office.');
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

export const requireRole = (...roles) => (req, _res, next) => (roles.includes(req.user?.role) ? next() : next(forbidden()));
export const staffOnly = requireRole('admin', 'instructor');
export const adminOnly = requireRole('admin');

/** Notifications (respecting each user's category preferences) and the academy activity feed. */
import { q, pool } from '../db.js';

const homeOf = { admin: '/admin', instructor: '/instructor', student: '/student' };

/**
 * Notify many users at once.
 * `link` is either a full path or a function of the recipient's role, e.g. (role) => `/${role}/messages`.
 */
export async function notifyMany(c, userIds, { category, title, body = '', link }) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return;
  const rows = await q(
    `select p.id, p.role, coalesce((up.prefs->'categories'->>$2)::boolean, true) as wants
       from profiles p left join user_prefs up on up.profile_id = p.id
      where p.id = any($1)`, [ids, category], c);
  const targets = rows.filter((r) => r.wants);
  if (!targets.length) return;
  const values = [];
  const params = [];
  targets.forEach((t, i) => {
    const l = typeof link === 'function' ? link(t.role, homeOf[t.role]) : link;
    params.push(t.id, category, title, body.slice(0, 500), l ?? null);
    const b = i * 5;
    values.push(`($${b + 1}, $${b + 2}::notification_category, $${b + 3}, $${b + 4}, $${b + 5})`);
  });
  await q(`insert into notifications (user_id, category, title, body, link) values ${values.join(',')}`, params, c);
}

export const notify = (c, userId, n) => notifyMany(c, [userId], n);

export async function logActivity(c = pool, { actorId, verb, target, kind }) {
  await q('insert into activity (actor_id, verb, target, kind) values ($1, $2, $3, $4)', [actorId, verb, target, kind], c);
}

export async function adminIds(c = pool) {
  return (await q(`select id from profiles where role = 'admin'`, [], c)).map((r) => r.id);
}

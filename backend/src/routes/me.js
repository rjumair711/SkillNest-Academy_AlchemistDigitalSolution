/** The signed-in user: role-scoped data bootstrap, profile and notification preferences. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, conflict, parse } from '../lib/http.js';
import { invalidateUser } from '../middleware/auth.js';
import { updateAuthEmail } from '../services/accounts.js';
import { buildBootstrap } from '../services/bootstrap.js';

const r = Router();

r.get('/bootstrap', ah(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json(await buildBootstrap(req.user));
}));

r.patch('/me', ah(async (req, res) => {
  const p = parse(z.object({
    name: z.string().trim().min(1).max(120).optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    phone: z.string().trim().max(40).optional(),
    bio: z.string().max(2000).optional(),
    avatar: z.string().url().max(1000).nullable().optional(),
  }), req.body);
  const me = req.user;
  await tx(async (c) => {
    if (p.email && p.email !== me.email.toLowerCase()) {
      if (await one('select 1 from profiles where lower(email) = $1 and id <> $2', [p.email, me.id], c)) throw conflict('Another account already uses this email.');
      await updateAuthEmail(me.authId, p.email);
    }
    await q(`update profiles set name = coalesce($2, name), email = coalesce($3, email), phone = coalesce($4, phone),
               avatar_url = case when $5::boolean then $6 else avatar_url end where id = $1`,
      [me.id, p.name ?? null, p.email ?? null, p.phone ?? null, 'avatar' in p, p.avatar ?? null], c);
    if (p.bio !== undefined && me.role === 'instructor') await q('update instructors set bio = $2 where profile_id = $1', [me.id, p.bio], c);
  });
  invalidateUser(me.id);
  res.json({ ok: true });
}));

const bool = z.boolean();
r.put('/me/prefs', ah(async (req, res) => {
  const prefs = parse(z.object({
    emailNotifications: bool, pushNotifications: bool, weeklyDigest: bool,
    categories: z.object({ course: bool, announcement: bool, deadline: bool, message: bool, fee: bool, achievement: bool, system: bool }),
  }), req.body);
  await q('insert into user_prefs (profile_id, prefs) values ($1, $2) on conflict (profile_id) do update set prefs = excluded.prefs', [req.user.id, prefs]);
  res.json({ ok: true });
}));

export default r;

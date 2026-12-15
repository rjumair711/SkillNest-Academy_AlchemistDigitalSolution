/** Direct 1-on-1 inbox between students and instructors/admins, and in-app notifications. */
import { Router } from 'express';
import { z } from 'zod';
import { one, q, tx } from '../db.js';
import { ah, badRequest, forbidden, notFound, parse } from '../lib/http.js';
import { optionalId } from '../lib/ids.js';
import { canContact } from '../services/access.js';
import { notify } from '../services/notify.js';

const r = Router();

async function participantOf(user, id) {
  const cv = await one('select * from conversations where id = $1', [id]);
  if (!cv) throw notFound('Conversation not found.');
  if (cv.participant_a !== user.id && cv.participant_b !== user.id) throw forbidden();
  return cv;
}

r.post('/conversations', ah(async (req, res) => {
  const b = parse(z.object({ id: optionalId('cv'), otherId: z.string(), courseId: z.string().optional() }), req.body);
  const me = req.user.id;
  const existing = await one(
    `select id from conversations where least(participant_a, participant_b) = least($1, $2) and greatest(participant_a, participant_b) = greatest($1, $2)`, [me, b.otherId]);
  if (existing) return res.json({ id: existing.id, existing: true });
  if (!(await canContact(req.user, b.otherId))) throw forbidden("You can't message this person.");
  await tx(async (c) => {
    await q('insert into conversations (id, participant_a, participant_b, course_id) values ($1, $2, $3, $4)', [b.id, me, b.otherId, b.courseId ?? null], c);
    await q('insert into conversation_reads (conversation_id, profile_id) values ($1, $2)', [b.id, me], c);
  });
  res.status(201).json({ id: b.id });
}));

r.post('/conversations/:id/messages', ah(async (req, res) => {
  const b = parse(z.object({
    id: optionalId('msg'),
    text: z.string().max(5000).default(''),
    attachment: z.object({ name: z.string().max(255), size: z.number().min(0), path: z.string().max(500) }).optional(),
  }), req.body);
  const cv = await participantOf(req.user, req.params.id);
  if (!b.text.trim() && !b.attachment) throw badRequest('Write a message or attach a file.');
  if (b.attachment && !b.attachment.path.startsWith(`messages/${cv.id}/`)) throw badRequest('Invalid attachment.');
  const me = req.user.id;
  const other = cv.participant_a === me ? cv.participant_b : cv.participant_a;
  const msg = await tx(async (c) => {
    const m = await one('insert into messages (id, conversation_id, sender_id, body, attachment) values ($1, $2, $3, $4, $5) returning id, created_at',
      [b.id, cv.id, me, b.text.trim(), b.attachment ? JSON.stringify(b.attachment) : null], c);
    await q(`insert into conversation_reads (conversation_id, profile_id, last_read_at) values ($1, $2, $3)
             on conflict (conversation_id, profile_id) do update set last_read_at = excluded.last_read_at`, [cv.id, me, m.created_at], c);
    await notify(c, other, { category: 'message', title: `New message from ${req.user.name}`, body: b.text.trim() || b.attachment?.name || '', link: (role) => `/${role}/messages?c=${cv.id}` });
    return m;
  });
  res.status(201).json({ id: msg.id, at: msg.created_at });
}));

r.post('/conversations/:id/read', ah(async (req, res) => {
  const cv = await participantOf(req.user, req.params.id);
  await q(`insert into conversation_reads (conversation_id, profile_id, last_read_at)
           values ($1, $2, coalesce((select max(created_at) from messages where conversation_id = $1), now()))
           on conflict (conversation_id, profile_id) do update set last_read_at = greatest(conversation_reads.last_read_at, excluded.last_read_at)`, [cv.id, req.user.id]);
  // reading a thread also clears its message notifications
  await q(`update notifications set read = true where user_id = $1 and category = 'message' and link like $2`, [req.user.id, `%c=${cv.id}`]);
  res.json({ ok: true });
}));

// ---------------- notifications ----------------
r.patch('/notifications/:id', ah(async (req, res) => {
  const { read } = parse(z.object({ read: z.boolean() }), req.body);
  await q('update notifications set read = $3 where id = $1 and user_id = $2', [req.params.id, req.user.id, read]);
  res.json({ ok: true });
}));
r.post('/notifications/read-all', ah(async (req, res) => {
  await q('update notifications set read = true where user_id = $1 and not read', [req.user.id]);
  res.json({ ok: true });
}));
r.delete('/notifications/:id', ah(async (req, res) => {
  await q('delete from notifications where id = $1 and user_id = $2', [req.params.id, req.user.id]);
  res.json({ ok: true });
}));

export default r;

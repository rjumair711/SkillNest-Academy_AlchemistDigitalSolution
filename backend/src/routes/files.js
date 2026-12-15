/**
 * Supabase Storage access.
 *  - Uploads: the API checks the caller may write to the folder, then returns a one-time signed upload URL.
 *    The browser sends the file straight to Storage (no size limits from this server, real progress bars).
 *  - Downloads/streaming: private files are served through short-lived signed URLs after an access check.
 *
 * Folders (private bucket `academy-files`):
 *   lessons/{courseId}/…        lesson videos and study materials      write: course editor   read: course viewers
 *   assignments/{assignmentId}/ assignment resources                   write: staff           read: staff + students in the batch
 *   announcements/{id}/         announcement attachments               write: staff           read: signed-in users
 *   submissions/{studentId}/    student solution files                 write: that student    read: student, their instructors, admins
 *   messages/{conversationId}/  message attachments                    write/read: participants (+ admins read)
 * Folders (public bucket `public-assets`):
 *   avatars/{profileId}/, thumbnails/{courseId}/
 */
import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { one } from '../db.js';
import { config } from '../config.js';
import { admin as supa } from '../supabase.js';
import { ah, badRequest, forbidden, parse } from '../lib/http.js';
import { assertCourseEditor, canViewCourse, canViewStudent, isAdmin } from '../services/access.js';

const r = Router();
const MB = 1024 * 1024;
const staff = (u) => u.role === 'admin' || u.role === 'instructor';
const seg = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);

async function participant(user, conversationId) {
  const cv = await one('select participant_a, participant_b from conversations where id = $1', [conversationId]);
  return !!cv && (cv.participant_a === user.id || cv.participant_b === user.id);
}

/** Returns { bucket, maxBytes } if `user` may upload into `kind/owner`, otherwise throws. */
async function checkWrite(user, kind, owner) {
  switch (kind) {
    case 'lessons': await assertCourseEditor(user, owner); return { bucket: config.privateBucket, maxBytes: 500 * MB };
    case 'assignments': if (!staff(user)) throw forbidden(); return { bucket: config.privateBucket, maxBytes: 50 * MB };
    case 'announcements': if (!staff(user)) throw forbidden(); return { bucket: config.privateBucket, maxBytes: 25 * MB };
    case 'submissions': if (user.role !== 'student' || owner !== user.id) throw forbidden(); return { bucket: config.privateBucket, maxBytes: 50 * MB };
    case 'messages': if (!(await participant(user, owner))) throw forbidden(); return { bucket: config.privateBucket, maxBytes: 25 * MB };
    case 'avatars': if (owner !== user.id && !isAdmin(user)) throw forbidden(); return { bucket: config.publicBucket, maxBytes: 5 * MB, image: true };
    case 'thumbnails': if (!staff(user)) throw forbidden(); return { bucket: config.publicBucket, maxBytes: 5 * MB, image: true };
    default: throw badRequest('Unknown upload folder.');
  }
}

async function checkRead(user, kind, owner) {
  switch (kind) {
    case 'lessons': return canViewCourse(user, owner);
    case 'assignments': {
      if (staff(user)) return true;
      return !!(await one('select 1 from assignments a join enrollments e on e.batch_id = a.batch_id where a.id = $1 and e.student_id = $2', [owner, user.id]));
    }
    case 'announcements': return true;
    case 'submissions': return canViewStudent(user, owner);
    case 'messages': return isAdmin(user) || participant(user, owner);
    default: return false;
  }
}

const safeName = (name) => name.normalize('NFKD').replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-').slice(-100) || 'file';

r.post('/files/upload-url', ah(async (req, res) => {
  const b = parse(z.object({ kind: z.string(), owner: seg, fileName: z.string().min(1).max(255), size: z.number().int().min(1), contentType: z.string().max(120).optional() }), req.body);
  const rule = await checkWrite(req.user, b.kind, b.owner);
  if (b.size > rule.maxBytes) throw badRequest(`File is larger than ${Math.round(rule.maxBytes / MB)} MB.`);
  if (rule.image && !/^image\/(png|jpe?g|webp|gif)$/.test(b.contentType ?? '')) throw badRequest('Choose a PNG, JPG or WebP image.');
  const path = `${b.kind}/${b.owner}/${randomUUID().slice(0, 8)}-${safeName(b.fileName)}`;
  const { data, error } = await supa.storage.from(rule.bucket).createSignedUploadUrl(path);
  if (error) throw badRequest(`Storage error: ${error.message}`);
  const publicUrl = rule.bucket === config.publicBucket ? supa.storage.from(rule.bucket).getPublicUrl(path).data.publicUrl : undefined;
  res.json({ bucket: rule.bucket, path, signedUrl: data.signedUrl, token: data.token, publicUrl });
}));

r.get('/files/url', ah(async (req, res) => {
  const { path, download } = parse(z.object({ path: z.string().min(3).max(500), download: z.string().max(255).optional() }), req.query);
  if (path.includes('..')) throw badRequest('Invalid path.');
  const [kind, owner] = path.split('/');
  if (!(await checkRead(req.user, kind, owner))) throw forbidden("You don't have access to this file.");
  const { data, error } = await supa.storage.from(config.privateBucket).createSignedUrl(path, 60 * 60, download ? { download } : undefined);
  if (error) throw badRequest(error.message.includes('not found') ? 'This file is no longer available.' : error.message);
  res.json({ url: data.signedUrl, expiresIn: 3600 });
}));

export default r;

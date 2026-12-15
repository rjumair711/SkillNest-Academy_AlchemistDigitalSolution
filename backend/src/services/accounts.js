/** Supabase Auth account lifecycle for people the academy registers. */
import { randomBytes } from 'node:crypto';
import { admin, anon } from '../supabase.js';
import { config } from '../config.js';
import { badRequest, conflict } from '../lib/http.js';

/**
 * Create a confirmed Auth user. With no password, a random one is set and the person
 * receives a "set your password" email that opens /activate in the web app.
 */
export async function createAuthUser({ email, name, role, password }) {
  const { data, error } = await admin.auth.admin.createUser({
    email, password: password || `${randomBytes(18).toString('base64url')}aA1!`, email_confirm: true, user_metadata: { name, role },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw conflict('Another account already uses this email.');
    throw badRequest(error.message);
  }
  let invited = false;
  if (!password) invited = await sendSetupEmail(email);
  return { authId: data.user.id, invited };
}

/** Sends the password set/reset email. Email delivery problems never fail the request. */
export async function sendSetupEmail(email) {
  try {
    const { error } = await anon.auth.resetPasswordForEmail(email, { redirectTo: `${config.frontendUrl}/activate` });
    if (error) console.warn('[auth] setup email not sent:', error.message);
    return !error;
  } catch (e) {
    console.warn('[auth] setup email not sent:', e.message);
    return false;
  }
}

export async function deleteAuthUser(authId) {
  if (!authId) return;
  await admin.auth.admin.deleteUser(authId).catch((e) => console.warn('[auth] cleanup failed:', e.message));
}

export async function updateAuthEmail(authId, email) {
  if (!authId) return;
  const { error } = await admin.auth.admin.updateUserById(authId, { email, email_confirm: true });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) throw conflict('Another account already uses this email.');
    throw badRequest(error.message);
  }
}

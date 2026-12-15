/** Authentication with Supabase Auth (email + password, password recovery). */
import { setRemember, supabase } from '@/lib/supabase';
import type { AuthUser } from '@/types';

export type AuthResult = { ok: true } | { ok: false; error: string; field?: 'email' | 'password' };

const friendly = (message: string) => {
  if (/invalid login credentials/i.test(message)) return 'Incorrect email or password. Please try again.';
  if (/email not confirmed/i.test(message)) return 'Confirm your email address first. Check your inbox for the link.';
  if (/rate limit|too many/i.test(message)) return 'Too many attempts. Wait a minute and try again.';
  return message;
};

export const authService = {
  async signIn(email: string, password: string, remember: boolean): Promise<AuthResult> {
    setRemember(remember);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error) return { ok: false, error: friendly(error.message), field: /credentials/i.test(error.message) ? 'password' : undefined };
    return { ok: true };
  },
  async requestPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: `${window.location.origin}/reset-password` });
    return error ? { ok: false as const, error: friendly(error.message) } : { ok: true as const };
  },
  /** Sets a new password. Requires the recovery session created by the email link (or a signed-in session). */
  async setPassword(password: string) {
    const { error } = await supabase.auth.updateUser({ password });
    return error ? { ok: false as const, error: friendly(error.message) } : { ok: true as const };
  },
  /** Re-check the current password, then change it. */
  async changePassword(email: string, current: string, next: string) {
    const check = await supabase.auth.signInWithPassword({ email, password: current });
    if (check.error) return { ok: false as const, error: 'Your current password is incorrect.' };
    return authService.setPassword(next);
  },
  async verifyEmail(email: string, code: string) {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code, type: 'email' });
    return error ? { ok: false as const, error: friendly(error.message) } : { ok: true as const };
  },
  async hasSession() {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  },
};

export const homeFor = (role: AuthUser['role']) => `/${role}`;

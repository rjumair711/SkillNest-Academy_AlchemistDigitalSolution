/**
 * Supabase client: used in the browser for authentication only (sign in, session refresh, password reset).
 * All data goes through the SkillNest API, which verifies the session's access token.
 */
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabaseConfigured = !!url && !!anonKey;
if (!supabaseConfigured) console.error('[SkillNest] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set. Copy frontend/.env.example to frontend/.env.');

const REMEMBER = 'skillnest:remember';
export const setRemember = (remember: boolean) => localStorage.setItem(REMEMBER, remember ? '1' : '0');

/** "Remember me" off keeps the session in sessionStorage, so it ends with the browser tab. */
const sessionStore = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) => {
    const remember = localStorage.getItem(REMEMBER) !== '0';
    (remember ? localStorage : sessionStorage).setItem(k, v);
    (remember ? sessionStorage : localStorage).removeItem(k);
  },
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'missing-anon-key', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'skillnest-auth', storage: sessionStore },
});

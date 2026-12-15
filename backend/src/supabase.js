/** Supabase clients: `admin` (service role, server only) for Auth admin + Storage; `anon` for password-reset emails. */
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

const opts = { auth: { autoRefreshToken: false, persistSession: false } };
export const admin = createClient(config.supabaseUrl, config.serviceRoleKey, opts);
export const anon = createClient(config.supabaseUrl, config.anonKey, opts);

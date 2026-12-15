/** HTTP client for the SkillNest API. Attaches the Supabase access token and normalises errors. */
import { supabase } from '@/lib/supabase';

export const API_URL = `${((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000').replace(/\/$/, '')}/api`;

export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) {
    super(message);
  }
}

async function authHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(method: string, path: string, body?: unknown, auth = true): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(auth ? await authHeader() : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach the SkillNest server. Check your connection and try again.");
  }
  const json = res.headers.get('content-type')?.includes('application/json') ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new Event('skillnest:unauthorized'));
    throw new ApiError(res.status, json?.error ?? `Request failed (${res.status})`, json?.details);
  }
  return json as T;
}

export interface UploadTarget {
  /** Storage folder kind, e.g. 'lessons', 'submissions'. See backend/src/routes/files.js. */
  kind: 'lessons' | 'assignments' | 'announcements' | 'submissions' | 'messages' | 'avatars' | 'thumbnails';
  /** Owning record id (course, assignment, student, conversation…). */
  owner: string;
}
export interface UploadResult { path: string; publicUrl?: string }

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = { ok: true }>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T = { ok: true }>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T = { ok: true }>(path: string, body: unknown) => request<T>('PUT', path, body),
  del: <T = { ok: true }>(path: string) => request<T>('DELETE', path),
  public: <T>(path: string) => request<T>('GET', `/public${path}`, undefined, false),

  /** Download an authenticated binary endpoint (PDF receipts, certificates) as a file. */
  async download(path: string, filename: string) {
    const res = await fetch(`${API_URL}${path}`, { headers: await authHeader() }).catch(() => null);
    if (!res) throw new ApiError(0, "Can't reach the SkillNest server.");
    if (!res.ok) {
      const j = await res.json().catch(() => null);
      throw new ApiError(res.status, j?.error ?? 'Download failed.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  /** Short-lived signed URL for a private Storage file the caller is allowed to read. */
  async fileUrl(path: string, download?: string) {
    const qs = new URLSearchParams({ path, ...(download ? { download } : {}) });
    return (await request<{ url: string }>('GET', `/files/url?${qs}`)).url;
  },

  /**
   * Upload a file straight to Supabase Storage: the API authorises the folder and returns a one-time signed URL.
   * Reports real progress (0–100) through `onProgress`.
   */
  async upload(file: File, target: UploadTarget, onProgress?: (p: number) => void, signal?: AbortSignal): Promise<UploadResult> {
    const sign = await request<{ signedUrl: string; path: string; publicUrl?: string }>('POST', '/files/upload-url', {
      kind: target.kind, owner: target.owner, fileName: file.name, size: file.size, contentType: file.type || undefined,
    });
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', sign.signedUrl);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(Math.min(99, Math.round((e.loaded / e.total) * 100))); };
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError(xhr.status, parseStorageError(xhr.responseText))));
      xhr.onerror = () => reject(new ApiError(0, 'Upload failed. Check your connection.'));
      xhr.onabort = () => reject(new ApiError(0, 'Upload cancelled.'));
      signal?.addEventListener('abort', () => xhr.abort());
      const form = new FormData();
      form.append('cacheControl', '3600');
      form.append('', file);
      xhr.send(form);
    });
    onProgress?.(100);
    return { path: sign.path, publicUrl: sign.publicUrl };
  },
};

function parseStorageError(text: string) {
  try {
    const j = JSON.parse(text);
    return j.message ?? j.error ?? 'Upload failed.';
  } catch {
    return 'Upload failed.';
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

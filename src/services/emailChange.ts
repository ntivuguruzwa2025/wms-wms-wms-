// Client for the backend SUPER ADMIN email-change + verification API.
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined || '').replace(/\/+$/, '');

export async function requestEmailChange(
  currentEmail: string,
  currentPassword: string,
  newEmail: string,
): Promise<{ ok: boolean; message?: string; code?: string }> {
  if (!API_BASE) return { ok: false, code: 'UNAVAILABLE' };
  try {
    const res = await fetch(`${API_BASE}/api/auth/change-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: currentEmail, currentPassword, newEmail }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) return { ok: true, message: json.message };
    return { ok: false, code: json?.error?.code || 'UNAVAILABLE', message: json?.error?.message };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

export async function verifyEmailChange(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!API_BASE) return { ok: false };
  try {
    const res = await fetch(`${API_BASE}/api/auth/verify-email?token=${encodeURIComponent(token)}`, {
      method: 'GET',
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok) return { ok: true, message: json.message };
    return { ok: false, message: json?.error?.message };
  } catch {
    return { ok: false };
  }
}

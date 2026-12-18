// Client for the backend password-recovery API (SUPER ADMIN / ADMIN only).
//
// The frontend app is localStorage-first and has no other backend calls, so
// these requests go to VITE_API_BASE_URL when configured. Without it the
// recovery endpoints are unreachable and we surface a neutral unavailable
// message — the browser never decides eligibility itself, and no token or
// credential is ever stored by the client.
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined || '').replace(/\/+$/, '');

export type ResetRequestResult =
  | { ok: true }
  | { ok: false; code: 'PASSWORD_RESET_UNAVAILABLE' | 'UNAVAILABLE' };

export type ResetConfirmResult =
  | { ok: true }
  | { ok: false; code: 'RESET_TOKEN_INVALID' | 'PASSWORD_WEAK' | 'PASSWORD_MISMATCH' | 'UNAVAILABLE' };

async function postJson(path: string, body: Record<string, string>): Promise<{ status: number; json: any }> {
  if (!API_BASE) return { status: 0, json: null };
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json };
}

export async function requestPasswordReset(email: string): Promise<ResetRequestResult> {
  try {
    const { status, json } = await postJson('/api/auth/forgot-password', { email });
    if (status === 200 && json && json.ok) return { ok: true };
    if (status === 403 && json?.error?.code === 'PASSWORD_RESET_UNAVAILABLE') {
      return { ok: false, code: 'PASSWORD_RESET_UNAVAILABLE' };
    }
    return { ok: false, code: 'UNAVAILABLE' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

export async function confirmPasswordReset(
  token: string,
  newPassword: string,
  confirmPassword: string,
): Promise<ResetConfirmResult> {
  try {
    const { status, json } = await postJson('/api/auth/reset-password', { token, newPassword, confirmPassword });
    if (status === 200 && json && json.ok) return { ok: true };
    const code = json?.error?.code;
    if (code === 'RESET_TOKEN_INVALID' || code === 'PASSWORD_WEAK' || code === 'PASSWORD_MISMATCH') {
      return { ok: false, code };
    }
    return { ok: false, code: 'UNAVAILABLE' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

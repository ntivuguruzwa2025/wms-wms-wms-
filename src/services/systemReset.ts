// Client for the backend System Reset API (SUPER ADMIN only).
// Mirrors the passwordReset service: requests go to VITE_API_BASE_URL when
// configured; without it the endpoints are unreachable and we surface a
// neutral unavailable message. Eligibility is always decided by the backend.
const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined || '').replace(/\/+$/, '');

export type BackupResult =
  | { ok: true; backupId: string; createdAt: string; valid: boolean; counts: Record<string, number>; data?: any }
  | { ok: false; code: string };

export type ResetResult =
  | { ok: true; resetType: string; resetAt: string; deleted: Record<string, number>; backupId: string; message: string }
  | { ok: false; code: string };

async function postJson(path: string, body: Record<string, any>): Promise<{ status: number; json: any }> {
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

async function getJson(path: string): Promise<{ status: number; json: any }> {
  if (!API_BASE) return { status: 0, json: null };
  const res = await fetch(`${API_BASE}${path}`, { method: 'GET' });
  let json: any = null;
  try { json = await res.json(); } catch { /* empty body */ }
  return { status: res.status, json };
}

export async function createBackup(email: string, password: string): Promise<BackupResult> {
  if (!API_BASE) return { ok: false, code: 'UNAVAILABLE' };
  try {
    const res = await fetch(`${API_BASE}/api/system/backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const json = await res.json().catch(() => null);
    if (res.status === 201 && json && json.ok) {
      return { ok: true, backupId: json.backupId, createdAt: json.createdAt, valid: json.valid, counts: json.counts || {} };
    }
    return { ok: false, code: json?.error?.code || 'BACKUP_FAILED' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

export async function downloadBackup(authToken: string, backupId: string): Promise<void> {
  if (!API_BASE) return;
  const res = await fetch(`${API_BASE}/api/system/backups/${backupId}/download`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `wms_backup_${backupId}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function resetOperational(email: string, password: string, backupId: string): Promise<ResetResult> {
  if (!API_BASE) return { ok: false, code: 'UNAVAILABLE' };
  try {
    const res = await fetch(`${API_BASE}/api/system/reset/operational`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, confirmationPhrase: 'RESET OPERATIONAL DATA', backupId }),
    });
    const json = await res.json().catch(() => null);
    if (res.status === 200 && json && json.ok) {
      return { ok: true, resetType: json.resetType, resetAt: json.resetAt, deleted: json.deleted || {}, backupId: json.backupId, message: json.message };
    }
    return { ok: false, code: json?.error?.code || 'RESET_FAILED' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

export async function restoreBackup(email: string, password: string, backupId: string): Promise<{ ok: boolean; code?: string }> {
  if (!API_BASE) return { ok: false, code: 'UNAVAILABLE' };
  try {
    const res = await fetch(`${API_BASE}/api/system/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, backupId }),
    });
    const json = await res.json().catch(() => null);
    if (res.status === 200 && json && json.ok) return { ok: true };
    return { ok: false, code: json?.error?.code || 'RESTORE_FAILED' };
  } catch {
    return { ok: false, code: 'UNAVAILABLE' };
  }
}

export { getJson };

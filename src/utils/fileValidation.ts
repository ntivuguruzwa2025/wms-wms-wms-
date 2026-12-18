// Upload guards shared by the document importer and the worker bulk import.
// Everything is parsed in the browser only; nothing is uploaded to a server.
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const DOCUMENT_EXTENSIONS = ['csv', 'xlsx', 'xls', 'pdf', 'doc', 'docx'];
export const WORKER_IMPORT_EXTENSIONS = ['csv'];

export type UploadCheck = 'OK' | 'FILE_TOO_LARGE' | 'FILE_TYPE_NOT_ALLOWED';

export function fileExtension(name: string): string {
  return (name || '').split('.').pop()?.toLowerCase() || '';
}

export function validateUploadFile(
  file: { name: string; size: number } | null | undefined,
  allowed: string[] = DOCUMENT_EXTENSIONS
): UploadCheck {
  if (!file) return 'FILE_TYPE_NOT_ALLOWED';
  if (file.size > MAX_UPLOAD_BYTES) return 'FILE_TOO_LARGE';
  if (!allowed.includes(fileExtension(file.name))) return 'FILE_TYPE_NOT_ALLOWED';
  return 'OK';
}

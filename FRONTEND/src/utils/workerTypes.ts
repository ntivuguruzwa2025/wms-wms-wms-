import type { TaskStatus } from '../types';
import type { TranslationKey } from './translations';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined || '').replace(/\/+$/, '');

export const WORKER_TYPES: string[] = [];

export const WORKER_TYPE_LABEL_KEY: Record<string, TranslationKey> = {};

export const TASK_STATUSES: TaskStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export const TASK_STATUS_LABEL_KEY: Record<TaskStatus, TranslationKey> = {
  PENDING: 'taskStatusPending',
  IN_PROGRESS: 'taskStatusInProgress',
  COMPLETED: 'taskStatusCompleted',
  CANCELLED: 'taskStatusCancelled',
};

export async function fetchWorkerTypes(): Promise<{ workerType: string; dailyRate: number }[]> {
  try {
    const res = await fetch(`${API_BASE}/api/worker-types`);
    if (!res.ok) return [];
    return (await res.json()).workerTypes || [];
  } catch {
    return [];
  }
}

export async function fetchWorkerTypeRates(): Promise<{ workerType: string; dailyRate: number }[]> {
  try {
    const res = await fetch(`${API_BASE}/api/worker-type-rates`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.rates || [];
  } catch {
    return [];
  }
}
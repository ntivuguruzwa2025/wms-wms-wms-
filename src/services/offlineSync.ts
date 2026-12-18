// Offline Sync Service for WMS
export type SyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

export interface SyncQueueItem {
  id: string;
  idempotencyKey: string;
  action: 'CREATE_WORKER' | 'UPDATE_WORKER' | 'ARCHIVE_WORKER' | 'UNARCHIVE_WORKER' | 'DELETE_WORKER' | 'RECORD_ATTENDANCE' | 'CONFIRM_PAYMENT';
  payload: Record<string, unknown>;
  timestamp: string;
  status: SyncStatus;
  retryCount: number;
  lastError?: string;
}

const QUEUE_KEY = 'wms_offline_queue';

export const offlineSyncService = {
  getQueue(): SyncQueueItem[] {
    try {
      const items = localStorage.getItem(QUEUE_KEY);
      return items ? JSON.parse(items) : [];
    } catch {
      return [];
    }
  },

  addToQueue(action: SyncQueueItem['action'], payload: Record<string, unknown>): SyncQueueItem {
    const queue = this.getQueue();
    const idempotencyKey = action + '_' + (payload.workerId || payload.capturerId || 'global') + '_' + (payload.attendanceDate || payload.paymentId || Date.now());
    // Check if an item with the same idempotency key already exists
    const existing = queue.find(item => item.idempotencyKey === idempotencyKey && item.status !== 'synced');
    if (existing) {
      return existing;
    }
    const newItem: SyncQueueItem = {
      id: 'sync_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      idempotencyKey,
      action,
      payload,
      timestamp: new Date().toISOString(),
      status: 'pending',
      retryCount: 0,
    };
    queue.push(newItem);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    return newItem;
  },

  clearQueue(): void {
    localStorage.removeItem(QUEUE_KEY);
  },

  removeItem(id: string): void {
    const queue = this.getQueue().filter((i) => i.id !== id);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  },

  async processQueue(syncHandler: (item: SyncQueueItem) => boolean | Promise<boolean>): Promise<number> {
    const queue = this.getQueue();
    if (queue.length === 0) return 0;
    const remaining: SyncQueueItem[] = [];
    let syncedCount = 0;

    for (const item of queue) {
      // Skip already synced items
      if (item.status === 'synced') {
        continue;
      }

      // Increment retry count
      item.retryCount = (item.retryCount || 0) + 1;

      try {
        const success = await syncHandler(item);
        if (success) {
          item.status = 'synced';
          syncedCount++;
        } else if (item.retryCount >= 3) {
          item.status = 'failed';
        } else {
          remaining.push(item);
        }
      } catch {
        if (item.retryCount >= 3) {
          item.status = 'failed';
        } else {
          remaining.push(item);
        }
      }
    }

    localStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    return syncedCount;
  },
};

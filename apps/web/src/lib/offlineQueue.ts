import Dexie, { Table } from 'dexie';
import { apiFetch } from './apiClient';

export interface PendingOfflineOrder {
  id?: number;
  idempotencyKey: string;
  payload: any;
  createdAt: string;
}

class PosOfflineDB extends Dexie {
  pendingOrders!: Table<PendingOfflineOrder>;

  constructor() {
    super('CleanPressOfflineDB_v2');
    this.version(1).stores({
      pendingOrders: '++id, idempotencyKey, createdAt',
    });
  }
}

export const offlineDb = new PosOfflineDB();

export async function queueOfflineOrder(idempotencyKey: string, payload: any) {
  await offlineDb.pendingOrders.add({
    idempotencyKey,
    payload,
    createdAt: new Date().toISOString(),
  });
}

export async function flushOfflineOrders(): Promise<number> {
  const items = await offlineDb.pendingOrders.toArray();
  let synced = 0;
  for (const item of items) {
    try {
      await apiFetch('/api/v1/pos/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': item.idempotencyKey },
        body: JSON.stringify(item.payload),
      });
      if (item.id !== undefined) await offlineDb.pendingOrders.delete(item.id);
      synced++;
    } catch {
      break; // Stop if still offline
    }
  }
  return synced;
}

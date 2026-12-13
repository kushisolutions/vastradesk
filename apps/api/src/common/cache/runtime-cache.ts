interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

/**
 * Lightweight in-memory read-through cache with prefix invalidation
 * and concurrent in-flight promise deduplication.
 */
class RuntimeCacheStore {
  private readonly store = new Map<string, CacheEntry<any>>();
  private readonly inflight = new Map<string, Promise<any>>();

  get<T>(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): T {
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
    return value;
  }

  async getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
  ): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    const active = this.inflight.get(key);
    if (active) {
      return active as Promise<T>;
    }

    const promise = loader()
      .then((val) => this.set(key, val, ttlMs))
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    return promise;
  }

  invalidatePrefix(prefix: string): void {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
    for (const key of this.inflight.keys()) {
      if (key.startsWith(prefix)) {
        this.inflight.delete(key);
      }
    }
  }

  invalidateTenant(tenantId: string): void {
    if (!tenantId) return;
    this.invalidatePrefix(`store:profile:${tenantId}`);
    this.invalidatePrefix(`store:services:${tenantId}`);
    this.invalidatePrefix(`store:rates:${tenantId}`);
    this.invalidatePrefix(`store:meta:${tenantId}`);
    this.invalidatePrefix(`store:hierarchy:${tenantId}`);
    this.invalidatePrefix(`orders:slots:${tenantId}`);
    this.invalidatePrefix(`orders:list:${tenantId}`);
    this.invalidatePrefix('auth:me:');
    this.invalidatePrefix('public:stores');
    this.invalidatePrefix('public:catalog:');
  }

  invalidateCatalogGlobal(): void {
    this.invalidatePrefix('catalog:');
    this.invalidatePrefix('store:services:');
    this.invalidatePrefix('store:rates:');
    this.invalidatePrefix('store:meta:');
    this.invalidatePrefix('store:hierarchy:');
    this.invalidatePrefix('public:stores');
    this.invalidatePrefix('public:catalog:');
  }

  invalidateOrders(tenantId: string): void {
    if (!tenantId) return;
    this.invalidatePrefix(`orders:slots:${tenantId}`);
    this.invalidatePrefix(`orders:list:${tenantId}`);
  }

  invalidateSlots(tenantId: string): void {
    if (!tenantId) return;
    this.invalidatePrefix(`orders:slots:${tenantId}`);
  }
}

export const runtimeCache = new RuntimeCacheStore();

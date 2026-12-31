interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const MAX_CACHE_ENTRIES = 2_000;

/**
 * Lightweight in-memory read-through cache with prefix invalidation,
 * bounded entry retention, and concurrent in-flight promise deduplication.
 */
class RuntimeCacheStore {
  private readonly store = new Map<string, CacheEntry<any>>();
  private readonly inflight = new Map<string, Promise<any>>();

  private pruneIfNeeded(now: number): void {
    if (this.store.size < MAX_CACHE_ENTRIES) return;
    // First pass: evict all expired entries
    for (const [k, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(k);
      }
    }
    // Second pass: if still at capacity, evict oldest entries (Map insertion order)
    while (this.store.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.store.delete(oldestKey);
    }
  }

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
    const now = Date.now();
    if (!this.store.has(key)) {
      this.pruneIfNeeded(now);
    } else {
      // Refresh insertion order for updated keys
      this.store.delete(key);
    }
    this.store.set(key, {
      value,
      expiresAt: now + ttlMs,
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

    let promise!: Promise<T>;
    promise = loader()
      .then((val) => {
        // Avoid writing stale data back if this key was invalidated while in flight
        if (this.inflight.get(key) === promise) {
          this.set(key, val, ttlMs);
        }
        return val;
      })
      .finally(() => {
        if (this.inflight.get(key) === promise) {
          this.inflight.delete(key);
        }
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

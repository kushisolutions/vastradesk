import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { IEventBus } from './event-bus.interface';

const PgBossLib = require('pg-boss');
const PgBoss = PgBossLib.PgBoss || PgBossLib.default || PgBossLib;

@Injectable()
export class PgBossEventBus implements IEventBus, OnModuleInit, OnModuleDestroy {
  private boss: any;
  private startPromise: Promise<void> | null = null;
  private isReady = false;
  private readonly logger = new Logger(PgBossEventBus.name);

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      this.logger.warn('DATABASE_URL is not set; pg-boss event bus is disabled');
      return;
    }

    this.boss = new PgBoss({
      connectionString,
      max: 1,
      pollingIntervalSeconds: 30,
      ssl: { rejectUnauthorized: false },
    });

    this.boss.on('error', (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`pg-boss runtime error: ${message}`);
    });
  }

  private ensureStarted(): Promise<void> {
    if (!this.boss) {
      return Promise.resolve();
    }

    if (!this.startPromise) {
      this.startPromise = this.boss
        .start()
        .then(() => {
          this.isReady = true;
          this.logger.log('pg-boss event bus started');
        })
        .catch((err: unknown) => {
          this.isReady = false;
          this.startPromise = null;
          const message = err instanceof Error ? err.message : String(err);
          this.logger.warn(
            `pg-boss failed to start (${message}); continuing without event queue`,
          );
        });
    }

    return this.startPromise;
  }

  async onModuleInit() {
    await this.ensureStarted();
  }

  async onModuleDestroy() {
    if (this.boss && this.isReady) {
      await this.boss.stop().catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`pg-boss stop error: ${message}`);
      });
    }
    this.isReady = false;
    this.startPromise = null;
  }

  async publish<T extends object>(eventName: string, payload: T): Promise<void> {
    await this.ensureStarted();
    if (!this.boss || !this.isReady) {
      this.logger.warn(`Skipped publishing "${eventName}" because pg-boss is unavailable`);
      return;
    }

    try {
      await this.boss.send(eventName, payload, { retryLimit: 3, retryDelay: 10 });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to publish "${eventName}": ${message}`);
    }
  }

  async subscribe<T extends object>(
    eventName: string,
    handler: (payload: T) => Promise<void>,
  ): Promise<void> {
    await this.ensureStarted();
    if (!this.boss || !this.isReady) {
      this.logger.warn(`Skipped subscribing to "${eventName}" because pg-boss is unavailable`);
      return;
    }

    try {
      await this.boss.createQueue(eventName);
      await this.boss.work(eventName, async (jobs: any[]) => {
        for (const job of jobs) {
          await handler(job.data);
        }
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Failed to subscribe to "${eventName}": ${message}`);
    }
  }
}
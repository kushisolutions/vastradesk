import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { IEventBus } from './event-bus.interface';

const PgBossLib = require('pg-boss');
const PgBoss = PgBossLib.PgBoss || PgBossLib.default || PgBossLib;

@Injectable()
export class PgBossEventBus implements IEventBus, OnModuleInit, OnModuleDestroy {
  private boss: any;
  private startPromise: Promise<void> | null = null;
  private readonly logger = new Logger(PgBossEventBus.name);

  constructor() {
    this.boss = new PgBoss(process.env.DATABASE_URL!);
  }

  private ensureStarted(): Promise<void> {
    if (!this.startPromise) {
      this.startPromise = this.boss.start().then(() => {
        this.logger.log('pg-boss event bus started');
      });
    }
    return this.startPromise;
  }

  async onModuleInit() {
    await this.ensureStarted();
  }

  async onModuleDestroy() {
    if (this.startPromise) {
      await this.boss.stop();
    }
  }

  async publish<T extends object>(eventName: string, payload: T): Promise<void> {
    await this.ensureStarted();
    await this.boss.send(eventName, payload, { retryLimit: 3, retryDelay: 10 });
  }

  async subscribe<T extends object>(
    eventName: string,
    handler: (payload: T) => Promise<void>,
  ): Promise<void> {
    await this.ensureStarted();
    await this.boss.createQueue(eventName);
    await this.boss.work(eventName, async (jobs: any[]) => {
      for (const job of jobs) {
        await handler(job.data);
      }
    });
  }
}

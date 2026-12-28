import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

const CONNECTION_ERROR_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024']);
const RETRYABLE_TX_ERROR_CODES = new Set(['P1001', 'P1002', 'P1017', 'P2024', 'P2028']);

function isTransientConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  if (typeof record.code === 'string' && CONNECTION_ERROR_CODES.has(record.code)) {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return (
    msg.includes('server has closed the connection') ||
    msg.includes('connection closed') ||
    msg.includes('connection reset') ||
    msg.includes('response from the engine was empty') ||
    msg.includes('engine is not yet connected') ||
    msg.includes("can't reach database server") ||
    msg.includes('timed out fetching a new connection')
  );
}

function isRetryableTransactionError(err: unknown): boolean {
  if (isTransientConnectionError(err)) return true;
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown };
  if (typeof record.code === 'string' && RETRYABLE_TX_ERROR_CODES.has(record.code)) {
    return true;
  }
  const msg = typeof record.message === 'string' ? record.message.toLowerCase() : '';
  return (
    msg.includes('transaction not found') ||
    msg.includes('expired transaction') ||
    msg.includes('closed transaction') ||
    msg.includes('transaction already closed')
  );
}

let sharedProxy: PrismaService | null = null;
let sharedBaseClient: PrismaClient | null = null;
let keepAliveTimer: NodeJS.Timeout | null = null;
let initCount = 0;

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private static readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      transactionOptions: {
        maxWait: 15_000,
        timeout: 30_000,
      },
    });

    if (sharedProxy) {
      return sharedProxy;
    }

    const base = this;
    sharedBaseClient = base;

    // Never call $disconnect() during a live request: doing so tears down the shared
    // Rust Query Engine for all concurrent requests ("Response from the Engine was empty").
    // Prisma's internal pool automatically opens a fresh socket on retry after P1017.
    const extended = base.$extends({
      query: {
        $allModels: {
          async $allOperations({ model, operation, args, query }) {
            let lastError: unknown;
            for (let attempt = 1; attempt <= 3; attempt++) {
              try {
                return await query(args);
              } catch (err) {
                lastError = err;
                if (attempt < 3 && isTransientConnectionError(err)) {
                  if (attempt === 1) {
                    PrismaService.logger.warn(
                      `Transient DB drop on ${model}.${operation}; retrying on fresh pool socket...`,
                    );
                  }
                  await new Promise((resolve) => setTimeout(resolve, 150 * attempt));
                  continue;
                }
                throw err;
              }
            }
            throw lastError;
          },
        },
      },
    });

    const onModuleInit = async (): Promise<void> => {
      initCount += 1;
      if (initCount > 1) return;

      try {
        await base.$connect();
      } catch (err) {
        PrismaService.logger.warn(
          `Initial Prisma $connect failed (${err instanceof Error ? err.message : String(err)}); will connect lazily.`,
        );
      }

      if (!keepAliveTimer) {
        keepAliveTimer = setInterval(() => {
          void base.$queryRawUnsafe('SELECT 1').catch(() => {
            // Silent keep-alive ping; Prisma pool replaces dead sockets automatically.
          });
        }, 55_000);
        keepAliveTimer.unref?.();
      }
    };

    const onModuleDestroy = async (): Promise<void> => {
      initCount = Math.max(0, initCount - 1);
      if (initCount > 0) return;

      if (keepAliveTimer) {
        clearInterval(keepAliveTimer);
        keepAliveTimer = null;
      }
      if (sharedBaseClient) {
        await sharedBaseClient.$disconnect().catch(() => {});
      }
    };

    const runTransactionWithRetry = async (...txArgs: any[]): Promise<any> => {
      const rawTx = (extended as any).$transaction.bind(extended);
      // Merge generous defaults for interactive transactions when caller omits timeout options
      const argsWithDefaults =
        typeof txArgs[0] === 'function'
          ? [
              txArgs[0],
              {
                maxWait: 15_000,
                timeout: 30_000,
                ...(txArgs[1] && typeof txArgs[1] === 'object' ? txArgs[1] : {}),
              },
            ]
          : txArgs;

      let lastError: unknown;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          return await rawTx(...argsWithDefaults);
        } catch (err) {
          lastError = err;
          if (attempt < 2 && isRetryableTransactionError(err)) {
            PrismaService.logger.warn(
              'Transient DB transaction drop (P2028/pooler); retrying transaction cleanly...',
            );
            await new Promise((resolve) => setTimeout(resolve, 250));
            continue;
          }
          throw err;
        }
      }
      throw lastError;
    };

    sharedProxy = new Proxy(extended as unknown as PrismaService, {
      get(target, prop, receiver) {
        if (prop === 'onModuleInit') return onModuleInit;
        if (prop === 'onModuleDestroy') return onModuleDestroy;
        if (prop === '$transaction') return runTransactionWithRetry;
        const value = Reflect.get(target, prop, receiver);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });

    return sharedProxy;
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
